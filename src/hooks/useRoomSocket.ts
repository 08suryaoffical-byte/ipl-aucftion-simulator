import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest } from '../lib/api.ts';
import type {
  AuctionEventEntry,
  AuctionOutcomeBanner,
  ChatMessageEntry,
  RoomNotificationBanner,
  RoomSnapshot,
} from '../shared/types.ts';

interface UseRoomSocketResult {
  room: RoomSnapshot | null;
  loading: boolean;
  error: string | null;
  connected: boolean;
  clockOffsetMs: number;
  outcomeBanner: AuctionOutcomeBanner | null;
  latestEvent: AuctionEventEntry | null;
  notifications: RoomNotificationBanner[];
  dismissNotification: (id: string) => void;
  dismissOutcome: () => void;
  refreshRoom: () => Promise<void>;
  placeBid: (expectedAmountLakhs?: number) => Promise<void>;
  passCurrentPlayer: () => Promise<void>;
  sendChatMessage: (message: string) => Promise<void>;
  setRoomSnapshot: (snap: RoomSnapshot) => void;
}

export function useRoomSocket(roomCode: string | null): UseRoomSocketResult {
  const { firebaseUser, getIdToken } = useAuth();
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [loading, setLoading] = useState(Boolean(roomCode));
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [outcomeBanner, setOutcomeBanner] = useState<AuctionOutcomeBanner | null>(null);
  const [latestEvent, setLatestEvent] = useState<AuctionEventEntry | null>(null);
  const [notifications, setNotifications] = useState<RoomNotificationBanner[]>([]);

  const socketRef = useRef<Socket | null>(null);
  const outcomeTimerRef = useRef<number | null>(null);

  const applySnapshot = useCallback((snap: RoomSnapshot) => {
    setRoom(snap);
    if (snap.serverTime) {
      const serverMs = new Date(snap.serverTime).getTime();
      if (Number.isFinite(serverMs)) {
        setClockOffsetMs(serverMs - Date.now());
      }
    }
    setLoading(false);
    setError(null);
  }, []);

  const refreshRoom = useCallback(async () => {
    if (!roomCode || !firebaseUser) return;
    try {
      const res = await apiRequest<{ room: RoomSnapshot }>(
        `/api/rooms/${encodeURIComponent(roomCode)}`,
      );
      applySnapshot(res.room);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load auction room.');
      setLoading(false);
    }
  }, [roomCode, firebaseUser, applySnapshot]);

  useEffect(() => {
    if (!roomCode || !firebaseUser) {
      setRoom(null);
      setLoading(false);
      setConnected(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    const connectSocket = async () => {
      try {
        const token = await getIdToken();
        if (cancelled || !token) return;

        await refreshRoom();
        if (cancelled) return;

        const socket = io(window.location.origin, {
          path: '/socket.io',
          auth: { token },
          transports: ['websocket', 'polling'],
          reconnection: true,
          reconnectionAttempts: Infinity,
          reconnectionDelay: 1000,
          reconnectionDelayMax: 5000,
        });

        socketRef.current = socket;

        const subscribe = () => {
          socket.emit(
            'room:subscribe',
            { code: roomCode },
            (ack: { ok?: boolean; data?: RoomSnapshot; error?: string }) => {
              if (cancelled) return;
              if (ack?.ok && ack.data) {
                applySnapshot(ack.data);
              } else if (ack?.error) {
                setError(ack.error);
              }
            },
          );
        };

        socket.on('connect', () => {
          if (cancelled) return;
          setConnected(true);
          subscribe();
        });

        socket.on('disconnect', () => {
          if (cancelled) return;
          setConnected(false);
        });

        socket.on('connect_error', async (err) => {
          if (cancelled) return;
          setConnected(false);
          const freshToken = await getIdToken().catch(() => null);
          if (freshToken && socket.auth) {
            (socket.auth as { token?: string }).token = freshToken;
          }
          console.warn('Socket connection warning:', err.message);
        });

        socket.on('room:state', (snapshot: RoomSnapshot) => {
          if (cancelled) return;
          applySnapshot(snapshot);
        });

        socket.on('auction:event', (event: AuctionEventEntry) => {
          if (cancelled) return;
          setLatestEvent(event);
          setRoom((prev) => {
            if (!prev) return prev;
            if (prev.commentaryFeed.some((e) => e.id === event.id)) return prev;
            return {
              ...prev,
              commentaryFeed: [event, ...prev.commentaryFeed].slice(0, 50),
            };
          });
        });

        socket.on('chat:message', (msg: ChatMessageEntry) => {
          if (cancelled) return;
          setRoom((prev) => {
            if (!prev) return prev;
            if (prev.chatMessages.some((m) => m.id === msg.id)) return prev;
            return {
              ...prev,
              chatMessages: [...prev.chatMessages, msg].slice(-100),
            };
          });
        });

        socket.on('auction:outcome', (outcome: AuctionOutcomeBanner) => {
          if (cancelled) return;
          setOutcomeBanner(outcome);
          if (outcomeTimerRef.current) {
            window.clearTimeout(outcomeTimerRef.current);
          }
          outcomeTimerRef.current = window.setTimeout(() => {
            setOutcomeBanner(null);
          }, 5500);
        });

        socket.on('room:notification', (notice: RoomNotificationBanner) => {
          if (cancelled) return;
          setNotifications((prev) => [notice, ...prev].slice(0, 4));
          window.setTimeout(() => {
            setNotifications((prev) => prev.filter((n) => n.id !== notice.id));
          }, 9000);
        });
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to connect to live auction.');
          setLoading(false);
        }
      }
    };

    void connectSocket();

    return () => {
      cancelled = true;
      if (outcomeTimerRef.current) {
        window.clearTimeout(outcomeTimerRef.current);
      }
      if (socketRef.current) {
        socketRef.current.emit('room:unsubscribe', { code: roomCode });
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, [roomCode, firebaseUser, getIdToken, refreshRoom, applySnapshot]);

  const placeBid = useCallback(
    async (expectedAmountLakhs?: number) => {
      if (!roomCode) return;
      const socket = socketRef.current;
      if (socket && socket.connected) {
        await new Promise<void>((resolve, reject) => {
          socket.emit(
            'auction:bid',
            { code: roomCode, expectedAmountLakhs },
            (ack: { ok?: boolean; data?: RoomSnapshot; error?: string }) => {
              if (ack?.ok && ack.data) {
                applySnapshot(ack.data);
                resolve();
              } else {
                reject(new Error(ack?.error || 'Bid could not be placed.'));
              }
            },
          );
        });
      } else {
        const res = await apiRequest<{ room: RoomSnapshot }>(
          `/api/rooms/${encodeURIComponent(roomCode)}/bid`,
          {
            method: 'POST',
            body: { expectedAmountLakhs },
          },
        );
        applySnapshot(res.room);
      }
    },
    [roomCode, applySnapshot],
  );

  const passCurrentPlayer = useCallback(async () => {
    if (!roomCode) return;
    const socket = socketRef.current;
    if (socket && socket.connected) {
      await new Promise<void>((resolve, reject) => {
        socket.emit(
          'auction:pass',
          { code: roomCode },
          (ack: { ok?: boolean; data?: RoomSnapshot; error?: string }) => {
            if (ack?.ok && ack.data) {
              applySnapshot(ack.data);
              resolve();
            } else {
              reject(new Error(ack?.error || 'Could not pass on current player.'));
            }
          },
        );
      });
    } else {
      const res = await apiRequest<{ room: RoomSnapshot }>(
        `/api/rooms/${encodeURIComponent(roomCode)}/pass`,
        { method: 'POST' },
      );
      applySnapshot(res.room);
    }
  }, [roomCode, applySnapshot]);

  const sendChatMessage = useCallback(
    async (message: string) => {
      if (!roomCode) return;
      const trimmed = message.trim();
      if (!trimmed) return;
      const socket = socketRef.current;
      if (socket && socket.connected) {
        await new Promise<void>((resolve, reject) => {
          socket.emit(
            'chat:send',
            { code: roomCode, message: trimmed },
            (ack: { ok?: boolean; error?: string }) => {
              if (ack?.ok) resolve();
              else reject(new Error(ack?.error || 'Message could not be sent.'));
            },
          );
        });
      } else {
        await apiRequest(`/api/rooms/${encodeURIComponent(roomCode)}/chat`, {
          method: 'POST',
          body: { message: trimmed },
        });
      }
    },
    [roomCode],
  );

  const dismissOutcome = useCallback(() => {
    setOutcomeBanner(null);
  }, []);

  const dismissNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  return {
    room,
    loading,
    error,
    connected,
    clockOffsetMs,
    outcomeBanner,
    latestEvent,
    notifications,
    dismissNotification,
    dismissOutcome,
    refreshRoom,
    placeBid,
    passCurrentPlayer,
    sendChatMessage,
    setRoomSnapshot: applySnapshot,
  };
}
