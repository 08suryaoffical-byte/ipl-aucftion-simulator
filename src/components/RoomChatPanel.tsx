import { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, ShieldAlert, Trash2, VolumeX } from 'lucide-react';
import { FranchiseCrest } from './FranchiseCrest.tsx';
import { apiRequest } from '../lib/api.ts';
import type { RoomSnapshot } from '../shared/types.ts';

const QUICK_EMOJIS = ['🏏', '🔥', '💰', '👏', '⚡', '🎯', '🏆', '😱'];

interface RoomChatPanelProps {
  room: RoomSnapshot;
  currentUid: string;
  isHost: boolean;
  sendChatMessage: (message: string) => Promise<void>;
  onRoomUpdated: (snap: RoomSnapshot) => void;
}

export function RoomChatPanel({
  room,
  currentUid,
  isHost,
  sendChatMessage,
  onRoomUpdated,
}: RoomChatPanelProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const myRecord =
    room.participants.find((p) => p.userUid === currentUid) ??
    room.spectators.find((p) => p.userUid === currentUid) ??
    null;

  const isMuted = Boolean(myRecord?.isChatMuted);

  const mutedUids = new Set(
    [...room.participants, ...room.spectators]
      .filter((p) => p.isChatMuted)
      .map((p) => p.userUid),
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [room.chatMessages.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending || isMuted) return;
    setSending(true);
    setError(null);
    try {
      await sendChatMessage(trimmed);
      setInput('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (messageId: number) => {
    try {
      const res = await apiRequest<{ room: RoomSnapshot }>(
        `/api/rooms/${encodeURIComponent(room.code)}/chat/${messageId}/delete`,
        { method: 'POST' },
      );
      onRoomUpdated(res.room);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to delete message.');
    }
  };

  const handleToggleMute = async (targetUid: string, currentlyMuted: boolean) => {
    try {
      const res = await apiRequest<{ room: RoomSnapshot }>(
        `/api/rooms/${encodeURIComponent(room.code)}/chat/mute`,
        {
          method: 'POST',
          body: { targetUserUid: targetUid, muted: !currentlyMuted },
        },
      );
      onRoomUpdated(res.room);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to update mute status.');
    }
  };

  return (
    <div className="flex flex-col h-[520px]">
      {/* Messages List */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5">
        {room.chatMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4">
            <MessageSquare className="w-7 h-7 text-slate-600 mb-2" />
            <p className="text-xs text-slate-400">
              Room chat is live. Coordinate trades, react to bidding wars, or cheer your franchise!
            </p>
          </div>
        ) : (
          room.chatMessages.map((msg) => {
            if (msg.isSystem) {
              return (
                <div
                  key={msg.id}
                  className="rounded-lg bg-[#D9A441]/10 border border-[#D9A441]/25 px-3 py-2 text-[11px] text-[#F0C45E]"
                >
                  <span className="font-semibold">AUCTION DESK · </span>
                  <span className="text-slate-100">{msg.message}</span>
                </div>
              );
            }

            const isSenderMuted = msg.senderUid ? mutedUids.has(msg.senderUid) : false;
            const canModerate = isHost && msg.senderUid && msg.senderUid !== room.hostUid;

            return (
              <div
                key={msg.id}
                className={`rounded-lg px-3 py-2 text-xs ${
                  msg.senderUid === currentUid
                    ? 'bg-[#2563EB]/15 border border-[#3B82F6]/25'
                    : 'bg-[#080B12] border border-white/8'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {msg.teamCode && <FranchiseCrest code={msg.teamCode} size="xs" />}
                    <span className="font-semibold text-white truncate">{msg.senderName}</span>
                    {msg.teamCode ? (
                      <span className="font-mono-num text-[10px] text-[#D9A441]">
                        {msg.teamCode}
                      </span>
                    ) : msg.isSpectator ? (
                      <span className="text-[10px] text-[#3B82F6]">Spectator</span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-[10px] text-slate-500 font-mono-num">
                      {new Date(msg.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    {isHost && !msg.isDeleted && (
                      <button
                        type="button"
                        onClick={() => handleDelete(msg.id)}
                        className="p-1 text-slate-500 hover:text-red-400 cursor-pointer"
                        title="Delete message (Host)"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                    {canModerate && msg.senderUid && (
                      <button
                        type="button"
                        onClick={() => handleToggleMute(msg.senderUid!, isSenderMuted)}
                        className={`p-1 cursor-pointer ${
                          isSenderMuted
                            ? 'text-red-400 hover:text-emerald-400'
                            : 'text-slate-500 hover:text-amber-400'
                        }`}
                        title={isSenderMuted ? 'Unmute user in chat' : 'Mute user in chat'}
                      >
                        <VolumeX className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
                <p
                  className={`mt-1 leading-relaxed break-words ${
                    msg.isDeleted ? 'italic text-slate-500' : 'text-slate-200'
                  }`}
                >
                  {msg.isDeleted ? 'Message removed by host.' : msg.message}
                </p>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick Emoji Row */}
      <div className="px-3 py-2 border-t border-white/10 bg-[#080B12] flex items-center gap-1 overflow-x-auto">
        {QUICK_EMOJIS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            disabled={isMuted || !myRecord}
            onClick={() => setInput((prev) => `${prev}${prev ? ' ' : ''}${emoji}`)}
            className="px-2 py-1 rounded hover:bg-white/10 text-sm disabled:opacity-35 cursor-pointer"
            title={`Insert ${emoji}`}
          >
            {emoji}
          </button>
        ))}
      </div>

      {error && (
        <div className="px-3 py-1.5 bg-red-500/15 text-[11px] text-red-300 border-t border-red-500/25">
          {error}
        </div>
      )}

      {/* Composer */}
      <form onSubmit={handleSubmit} className="p-3 border-t border-white/10 bg-[#0B0F17]">
        {isMuted ? (
          <div className="flex items-center gap-2 text-xs text-amber-300 py-1.5">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>You have been muted in room chat by the host.</span>
          </div>
        ) : !myRecord ? (
          <p className="text-xs text-slate-500 py-1.5">
            Join the room as a franchise owner or spectator to chat.
          </p>
        ) : (
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={400}
              placeholder="Send message to room..."
              className="flex-1 min-w-0 rounded-lg bg-[#06080D] border border-white/15 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-[#D9A441] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="p-2 rounded-lg bg-[#D9A441] text-[#06080D] hover:bg-[#F0C45E] disabled:opacity-40 cursor-pointer shrink-0"
              aria-label="Send chat message"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
