import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import { adminAuth } from './src/lib/firebase-admin.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { getOrCreateUser, updateUserDisplayName } from './src/db/users.ts';
import { getAllActivePlayers, importPlayersDataset } from './src/db/players.ts';
import {
  getUserWatchlist,
  removeWatchlistPlayer,
  upsertWatchlistPlayer,
} from './src/db/watchlist.ts';
import {
  attachSocketServer,
  broadcastRoomSnapshot,
  bringNextPlayerOnBlock,
  closeTradingWindow,
  correctAccidentalBid,
  createAuctionRoom,
  endAuction,
  finalizeChampionship,
  getRoomReplayEvents,
  getRoomSnapshot,
  hostDeleteChatMessage,
  hostHammerCurrentLot,
  hostSkipPendingPlayer,
  hostToggleChatMute,
  joinAuctionRoom,
  listUserRooms,
  passOnCurrentPlayer,
  pauseAuction,
  placeHumanBid,
  postRoomChatMessage,
  reopenTradingWindow,
  reopenUnsoldPlayers,
  reorderUpcomingQueue,
  resumeAuction,
  selectOrAssignFranchise,
  skipCurrentPlayer,
  startAuction,
  toggleParticipantReady,
  trackUserSocketJoin,
  trackUserSocketLeave,
  undoLastCompletedSale,
  updateHostSettings,
  updateLobbyRules,
} from './src/server/auctionService.ts';
import {
  proposeTrade,
  respondToTrade,
  saveFranchisePlayingXi,
} from './src/server/tradeAndSquadService.ts';
import { isValidTeamCode } from './src/shared/franchises.ts';

const PORT = 3000;
const isProd = process.env.NODE_ENV === 'production';

async function bootstrap() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  const server = http.createServer(app);
  const allowedHost = process.env.APP_URL ? new URL(process.env.APP_URL).host : null;
  const io = new SocketIOServer(server, {
    path: '/socket.io',
    cors: {
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        try {
          const parsed = new URL(origin);
          if (
            parsed.hostname === 'localhost' ||
            parsed.hostname === '127.0.0.1' ||
            (allowedHost && parsed.host === allowedHost) ||
            parsed.hostname.endsWith('.run.app')
          ) {
            return callback(null, true);
          }
          return callback(new Error('Origin not allowed'));
        } catch {
          return callback(new Error('Invalid origin'));
        }
      },
      credentials: true,
    },
  });

  attachSocketServer(io);

  // Socket.IO authentication via Firebase ID token
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token || typeof token !== 'string') {
        return next(new Error('Unauthorized: Missing authentication token.'));
      }
      const decoded = await adminAuth.verifyIdToken(token);
      socket.data.user = decoded;
      await getOrCreateUser(
        decoded.uid,
        decoded.email || `${decoded.uid}@ipl-arena.local`,
        decoded.name || decoded.email?.split('@')[0] || 'Team Owner',
        decoded.picture || null,
      );
      next();
    } catch (err) {
      console.error('Socket auth verification failed:', err);
      next(new Error('Unauthorized: Invalid authentication token.'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user as { uid: string; name?: string };
    const joinedRooms = new Set<string>();

    socket.on('room:subscribe', async (payload: { code?: string }, ack?: (res: unknown) => void) => {
      try {
        const code = String(payload?.code || '').trim().toUpperCase();
        if (!code) {
          ack?.({ ok: false, error: 'Room code is required.' });
          return;
        }
        const snapshot = await getRoomSnapshot(code);
        if (!snapshot) {
          ack?.({ ok: false, error: 'Auction room not found.' });
          return;
        }
        await socket.join(`room:${code}`);
        joinedRooms.add(code);
        trackUserSocketJoin(code, user.uid, socket.id);
        await broadcastRoomSnapshot(code);
        const updated = await getRoomSnapshot(code);
        ack?.({ ok: true, data: updated });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to subscribe to room.';
        ack?.({ ok: false, error: message });
      }
    });

    socket.on('room:unsubscribe', async (payload: { code?: string }) => {
      const code = String(payload?.code || '').trim().toUpperCase();
      if (!code) return;
      await socket.leave(`room:${code}`);
      joinedRooms.delete(code);
      trackUserSocketLeave(code, user.uid, socket.id);
      void broadcastRoomSnapshot(code);
    });

    socket.on(
      'auction:bid',
      async (
        payload: { code?: string; expectedAmountLakhs?: number },
        ack?: (res: unknown) => void,
      ) => {
        try {
          const code = String(payload?.code || '').trim().toUpperCase();
          const snapshot = await placeHumanBid({
            roomCode: code,
            bidderUid: user.uid,
            expectedAmountLakhs:
              typeof payload?.expectedAmountLakhs === 'number'
                ? payload.expectedAmountLakhs
                : undefined,
          });
          ack?.({ ok: true, data: snapshot });
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : 'Bid could not be placed.';
          ack?.({ ok: false, error: message });
        }
      },
    );

    socket.on('auction:pass', async (payload: { code?: string }, ack?: (res: unknown) => void) => {
      try {
        const code = String(payload?.code || '').trim().toUpperCase();
        const snapshot = await passOnCurrentPlayer(code, user.uid);
        ack?.({ ok: true, data: snapshot });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to pass.';
        ack?.({ ok: false, error: message });
      }
    });

    socket.on(
      'chat:send',
      async (payload: { code?: string; message?: string }, ack?: (res: unknown) => void) => {
        try {
          const code = String(payload?.code || '').trim().toUpperCase();
          const entry = await postRoomChatMessage({
            roomCode: code,
            userUid: user.uid,
            message: String(payload?.message || ''),
          });
          ack?.({ ok: true, data: entry });
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : 'Failed to send chat message.';
          ack?.({ ok: false, error: message });
        }
      },
    );

    socket.on('disconnect', () => {
      for (const code of joinedRooms) {
        trackUserSocketLeave(code, user.uid, socket.id);
        void broadcastRoomSnapshot(code);
      }
      joinedRooms.clear();
    });
  });

  // =========================================================================
  // REST API ROUTES
  // =========================================================================

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, time: new Date().toISOString() });
  });

  app.get('/api/players', async (_req, res) => {
    try {
      const list = await getAllActivePlayers();
      const indianCount = list.filter((p) => !p.isOverseas).length;
      const overseasCount = list.length - indianCount;
      res.json({
        players: list,
        summary: {
          total: list.length,
          indian: indianCount,
          overseas: overseasCount,
        },
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to load players.';
      res.status(500).json({ error: message });
    }
  });

  // Profile endpoints
  app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const profile = await getOrCreateUser(
        req.user!.uid,
        req.user!.email || `${req.user!.uid}@ipl-arena.local`,
        req.user!.name || req.user!.email?.split('@')[0] || 'Team Owner',
        req.user!.picture || null,
      );
      res.json({ user: profile });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to fetch user profile.';
      res.status(500).json({ error: message });
    }
  });

  app.patch('/api/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const displayName = String(req.body?.displayName || '').trim();
      if (!displayName) {
        return res.status(400).json({ error: 'Display name is required.' });
      }
      const updated = await updateUserDisplayName(req.user!.uid, displayName);
      res.json({ user: updated });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to update profile.';
      res.status(400).json({ error: message });
    }
  });

  // Private Player Watchlist endpoints (strictly scoped to req.user.uid)
  app.get('/api/watchlist', requireAuth, async (req: AuthRequest, res) => {
    try {
      const items = await getUserWatchlist(req.user!.uid);
      res.json({ watchlist: items });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to fetch watchlist.';
      res.status(500).json({ error: message });
    }
  });

  app.put('/api/watchlist/:playerId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const playerId = Number(req.params.playerId);
      if (!Number.isInteger(playerId) || playerId <= 0) {
        return res.status(400).json({ error: 'Invalid player ID.' });
      }
      const note = typeof req.body?.note === 'string' ? req.body.note : '';
      const entry = await upsertWatchlistPlayer(req.user!.uid, playerId, note);
      res.json({ entry });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to save watchlist entry.';
      res.status(400).json({ error: message });
    }
  });

  app.delete('/api/watchlist/:playerId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const playerId = Number(req.params.playerId);
      if (!Number.isInteger(playerId) || playerId <= 0) {
        return res.status(400).json({ error: 'Invalid player ID.' });
      }
      await removeWatchlistPlayer(req.user!.uid, playerId);
      res.json({ ok: true });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to remove watchlist entry.';
      res.status(400).json({ error: message });
    }
  });

  // Admin player database CSV/JSON import
  app.post('/api/admin/players/import', requireAuth, async (req: AuthRequest, res) => {
    try {
      const records = req.body?.players;
      const result = await importPlayersDataset(records);
      res.json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Import failed.';
      res.status(400).json({ error: message });
    }
  });

  // Rooms listing & lifecycle
  app.get('/api/rooms', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rooms = await listUserRooms(req.user!.uid);
      res.json({ rooms });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to list rooms.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/rooms', requireAuth, async (req: AuthRequest, res) => {
    try {
      const roomName = String(req.body?.name || 'IPL 2027 Mega Auction');
      const displayName = String(req.body?.displayName || req.user!.name || 'Auction Host');
      const hostTeamCode = isValidTeamCode(req.body?.hostTeamCode) ? req.body.hostTeamCode : null;
      const snapshot = await createAuctionRoom({
        hostUid: req.user!.uid,
        hostDisplayName: displayName,
        roomName,
        rules: req.body?.rules,
        hostTeamCode,
      });
      res.status(201).json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to create room.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/rooms/join', requireAuth, async (req: AuthRequest, res) => {
    try {
      const code = String(req.body?.code || '').trim().toUpperCase();
      const displayName = String(req.body?.displayName || req.user!.name || 'Team Owner');
      const asSpectator = Boolean(req.body?.asSpectator);
      if (!code) return res.status(400).json({ error: 'Room code is required.' });
      const snapshot = await joinAuctionRoom({
        roomCode: code,
        userUid: req.user!.uid,
        displayName,
        asSpectator,
      });
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to join room.';
      res.status(400).json({ error: message });
    }
  });

  app.get('/api/rooms/:code', requireAuth, async (req: AuthRequest, res) => {
    try {
      const snapshot = await getRoomSnapshot(String(req.params.code));
      if (!snapshot) return res.status(404).json({ error: 'Auction room not found.' });
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to load room.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/rooms/:code/replay', requireAuth, async (req: AuthRequest, res) => {
    try {
      const events = await getRoomReplayEvents(String(req.params.code));
      res.json({ events });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to load replay events.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/rooms/:code/franchise', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rawTeam = req.body?.teamCode;
      const teamCode = rawTeam === null ? null : isValidTeamCode(rawTeam) ? rawTeam : undefined;
      if (teamCode === undefined) {
        return res.status(400).json({ error: 'Invalid franchise code.' });
      }
      const targetUserUid =
        typeof req.body?.targetUserUid === 'string' ? req.body.targetUserUid : undefined;
      const snapshot = await selectOrAssignFranchise({
        roomCode: String(req.params.code),
        actorUid: req.user!.uid,
        teamCode,
        targetUserUid,
      });
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to assign franchise.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/rooms/:code/ready', requireAuth, async (req: AuthRequest, res) => {
    try {
      const snapshot = await toggleParticipantReady({
        roomCode: String(req.params.code),
        userUid: req.user!.uid,
        isReady: Boolean(req.body?.isReady),
      });
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to update ready status.';
      res.status(400).json({ error: message });
    }
  });

  app.patch('/api/rooms/:code/rules', requireAuth, async (req: AuthRequest, res) => {
    try {
      const snapshot = await updateLobbyRules({
        roomCode: String(req.params.code),
        hostUid: req.user!.uid,
        rules: req.body?.rules || {},
      });
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to update rules.';
      res.status(400).json({ error: message });
    }
  });

  // Chat & Host Moderation endpoints
  app.post('/api/rooms/:code/chat', requireAuth, async (req: AuthRequest, res) => {
    try {
      const entry = await postRoomChatMessage({
        roomCode: String(req.params.code),
        userUid: req.user!.uid,
        message: String(req.body?.message || ''),
      });
      res.json({ message: entry });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to send message.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/rooms/:code/chat/:messageId/delete', requireAuth, async (req: AuthRequest, res) => {
    try {
      const messageId = Number(req.params.messageId);
      if (!Number.isInteger(messageId) || messageId <= 0) {
        return res.status(400).json({ error: 'Invalid message ID.' });
      }
      const snapshot = await hostDeleteChatMessage({
        roomCode: String(req.params.code),
        hostUid: req.user!.uid,
        messageId,
      });
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to delete message.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/rooms/:code/chat/mute', requireAuth, async (req: AuthRequest, res) => {
    try {
      const targetUserUid = String(req.body?.targetUserUid || '');
      const muted = Boolean(req.body?.muted);
      if (!targetUserUid) return res.status(400).json({ error: 'Target participant required.' });
      const snapshot = await hostToggleChatMute({
        roomCode: String(req.params.code),
        hostUid: req.user!.uid,
        targetUserUid,
        muted,
      });
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to update mute status.';
      res.status(400).json({ error: message });
    }
  });

  // Live Auction REST fallbacks + Host Auctioneer Admin controls
  app.post('/api/rooms/:code/bid', requireAuth, async (req: AuthRequest, res) => {
    try {
      const expectedAmountLakhs =
        typeof req.body?.expectedAmountLakhs === 'number'
          ? req.body.expectedAmountLakhs
          : undefined;
      const snapshot = await placeHumanBid({
        roomCode: String(req.params.code),
        bidderUid: req.user!.uid,
        expectedAmountLakhs,
      });
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Bid rejected.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/rooms/:code/pass', requireAuth, async (req: AuthRequest, res) => {
    try {
      const snapshot = await passOnCurrentPlayer(String(req.params.code), req.user!.uid);
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Pass failed.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/rooms/:code/admin/start', requireAuth, async (req: AuthRequest, res) => {
    try {
      const snapshot = await startAuction(String(req.params.code), req.user!.uid);
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not start auction.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/rooms/:code/admin/next-player', requireAuth, async (req: AuthRequest, res) => {
    try {
      const playerId = typeof req.body?.playerId === 'number' ? req.body.playerId : undefined;
      const snapshot = await bringNextPlayerOnBlock(
        String(req.params.code),
        req.user!.uid,
        playerId,
      );
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not select next player.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/rooms/:code/admin/hammer', requireAuth, async (req: AuthRequest, res) => {
    try {
      const snapshot = await hostHammerCurrentLot(String(req.params.code), req.user!.uid);
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not hammer lot.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/rooms/:code/admin/pause', requireAuth, async (req: AuthRequest, res) => {
    try {
      const snapshot = await pauseAuction(String(req.params.code), req.user!.uid);
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not pause auction.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/rooms/:code/admin/resume', requireAuth, async (req: AuthRequest, res) => {
    try {
      const snapshot = await resumeAuction(String(req.params.code), req.user!.uid);
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not resume auction.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/rooms/:code/admin/skip', requireAuth, async (req: AuthRequest, res) => {
    try {
      const snapshot = await skipCurrentPlayer(String(req.params.code), req.user!.uid);
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not skip player.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/rooms/:code/admin/correct-bid', requireAuth, async (req: AuthRequest, res) => {
    try {
      const snapshot = await correctAccidentalBid(String(req.params.code), req.user!.uid);
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not correct bid.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/rooms/:code/admin/undo-sale', requireAuth, async (req: AuthRequest, res) => {
    try {
      const snapshot = await undoLastCompletedSale(String(req.params.code), req.user!.uid);
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not undo last sale.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/rooms/:code/admin/reopen-unsold', requireAuth, async (req: AuthRequest, res) => {
    try {
      const playerId = typeof req.body?.playerId === 'number' ? req.body.playerId : undefined;
      const snapshot = await reopenUnsoldPlayers(
        String(req.params.code),
        req.user!.uid,
        playerId,
      );
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not reopen unsold players.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/rooms/:code/admin/end', requireAuth, async (req: AuthRequest, res) => {
    try {
      const snapshot = await endAuction(String(req.params.code), req.user!.uid);
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not end auction.';
      res.status(400).json({ error: message });
    }
  });

  // =========================================================================
  // PHASE 3: LIVE HOST SETTINGS, QUEUE ORDERING, TRADING & PLAYING XI
  // =========================================================================
  app.patch('/api/rooms/:code/settings', requireAuth, async (req: AuthRequest, res) => {
    try {
      const result = await updateHostSettings({
        roomCode: String(req.params.code),
        hostUid: req.user!.uid,
        rules: req.body?.rules || {},
        confirmImpact: Boolean(req.body?.confirmImpact),
      });
      res.json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not update auction settings.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/rooms/:code/queue/reorder', requireAuth, async (req: AuthRequest, res) => {
    try {
      const playerId = Number(req.body?.playerId);
      if (!Number.isInteger(playerId) || playerId <= 0) {
        return res.status(400).json({ error: 'Valid playerId is required.' });
      }
      const direction =
        req.body?.direction === 'UP' ||
        req.body?.direction === 'DOWN' ||
        req.body?.direction === 'TOP' ||
        req.body?.direction === 'BOTTOM'
          ? req.body.direction
          : undefined;
      const targetPosition =
        typeof req.body?.targetPosition === 'number' ? req.body.targetPosition : undefined;

      const snapshot = await reorderUpcomingQueue({
        roomCode: String(req.params.code),
        hostUid: req.user!.uid,
        playerId,
        direction,
        targetPosition,
      });
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not reorder upcoming queue.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/rooms/:code/queue/skip', requireAuth, async (req: AuthRequest, res) => {
    try {
      const playerId = Number(req.body?.playerId);
      if (!Number.isInteger(playerId) || playerId <= 0) {
        return res.status(400).json({ error: 'Valid playerId is required.' });
      }
      const snapshot = await hostSkipPendingPlayer({
        roomCode: String(req.params.code),
        hostUid: req.user!.uid,
        playerId,
      });
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not skip upcoming player.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/rooms/:code/phases/close-trading', requireAuth, async (req: AuthRequest, res) => {
    try {
      const snapshot = await closeTradingWindow(String(req.params.code), req.user!.uid);
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not close trading window.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/rooms/:code/phases/reopen-trading', requireAuth, async (req: AuthRequest, res) => {
    try {
      const snapshot = await reopenTradingWindow(String(req.params.code), req.user!.uid);
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not reopen trading window.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/rooms/:code/phases/finalize', requireAuth, async (req: AuthRequest, res) => {
    try {
      const snapshot = await finalizeChampionship(String(req.params.code), req.user!.uid);
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not finalize championship.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/rooms/:code/trades', requireAuth, async (req: AuthRequest, res) => {
    try {
      const snapshot = await proposeTrade({
        roomCode: String(req.params.code),
        actorUid: req.user!.uid,
        input: req.body || {},
      });
      res.status(201).json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Trade proposal failed.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/rooms/:code/trades/:tradeId/respond', requireAuth, async (req: AuthRequest, res) => {
    try {
      const tradeId = Number(req.params.tradeId);
      if (!Number.isInteger(tradeId) || tradeId <= 0) {
        return res.status(400).json({ error: 'Invalid trade ID.' });
      }
      const action = String(req.body?.action || '').toUpperCase();
      if (
        action !== 'ACCEPT' &&
        action !== 'REJECT' &&
        action !== 'COUNTER' &&
        action !== 'CANCEL' &&
        action !== 'HOST_APPROVE' &&
        action !== 'HOST_REJECT'
      ) {
        return res.status(400).json({ error: 'Invalid trade action.' });
      }
      const snapshot = await respondToTrade({
        roomCode: String(req.params.code),
        tradeId,
        actorUid: req.user!.uid,
        action,
        counterOffer: req.body?.counterOffer,
      });
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Trade action failed.';
      res.status(400).json({ error: message });
    }
  });

  app.put('/api/rooms/:code/playing-xi', requireAuth, async (req: AuthRequest, res) => {
    try {
      const snapshot = await saveFranchisePlayingXi({
        roomCode: String(req.params.code),
        actorUid: req.user!.uid,
        input: req.body || {},
      });
      res.json({ room: snapshot });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not save Playing XI.';
      res.status(400).json({ error: message });
    }
  });

  // =========================================================================
  // VITE / STATIC SPA SERVING
  // =========================================================================
  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api|\/socket\.io).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`IPL 2027 Auction Arena server listening on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
