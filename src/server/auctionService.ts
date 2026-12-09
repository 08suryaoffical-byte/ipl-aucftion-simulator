import crypto from 'node:crypto';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import type { Server as SocketIOServer } from 'socket.io';
import { db } from '../db/index.ts';
import {
  auctionEvents,
  auctionRooms,
  bids,
  franchisePlayingXis,
  players,
  roomChatMessages,
  roomParticipants,
  roomPlayerStates,
  roomSettingsHistory,
  roomTrades,
} from '../db/schema.ts';
import { ensurePlayersSeeded, mapPlayerRow } from '../db/players.ts';
import { isValidTeamCode, type TeamCode } from '../shared/franchises.ts';
import { getNextBidLakhs, validateParticipantBid } from '../shared/auctionRules.ts';
import {
  commentaryAuctionEnded,
  commentaryAuctionPaused,
  commentaryAuctionResumed,
  commentaryAuctionStarted,
  commentaryBidCorrected,
  commentaryBidPlaced,
  commentaryGoingOnce,
  commentaryGoingTwice,
  commentaryPlayerPresented,
  commentaryPlayerSkipped,
  commentaryPlayerSold,
  commentaryPlayerUnsold,
  commentaryRoundReopened,
  commentarySaleUndone,
} from '../shared/commentaryTemplates.ts';
import type {
  AuctionEventEntry,
  AuctionEventType,
  AuctionOutcomeBanner,
  BidEntry,
  ChatMessageEntry,
  DetailedPlayerCategory,
  FormationLayoutId,
  IncrementMode,
  ParticipantState,
  PlayerRole,
  PlayingXiConfig,
  RoomNotificationBanner,
  RoomPlayerItem,
  RoomPlayerStatus,
  RoomRulesConfig,
  RoomSnapshot,
  RoomStatus,
  RoomSummary,
  SelectionOrderMode,
  SettingsChangeEntry,
  SquadPlayer,
  TeamAssignmentMode,
  TradeProposalEntry,
  TradeStatus,
  TradeType,
} from '../shared/types.ts';

const VALID_ROLES = new Set<PlayerRole>(['Batsman', 'Bowler', 'All-Rounder', 'Wicketkeeper']);
const ALL_DETAILED_CATEGORIES: DetailedPlayerCategory[] = [
  'Batsman',
  'Fast Bowler',
  'Spin Bowler',
  'All-Rounder',
  'Wicketkeeper',
  'Wicketkeeper-Batsman',
];
const VALID_DETAILED_CATEGORIES = new Set<DetailedPlayerCategory>(ALL_DETAILED_CATEGORIES);
const VALID_SELECTION_MODES = new Set<SelectionOrderMode>([
  'SET_PRIORITY',
  'BASE_PRICE_DESC',
  'ROLE_GROUPED',
  'CUSTOM',
]);

export const SET_PRIORITY: Record<string, number> = {
  'M1 - Marquee Set 1': 1,
  'M2 - Marquee Set 2': 2,
  'BA1 - Capped Batters': 3,
  'WK1 - Capped Wicketkeepers': 4,
  'AL1 - Capped All-Rounders': 5,
  'FA1 - Capped Fast Bowlers': 6,
  'SP1 - Capped Spinners': 7,
  'OBA1 - Overseas Batters': 8,
  'OWK1 - Overseas Wicketkeepers': 9,
  'OAL1 - Overseas All-Rounders': 10,
  'OFA1 - Overseas Fast Bowlers': 11,
  'OSP1 - Overseas Spinners': 12,
  'IPL26 - Verified 2026 IPL': 13,
  'OVS1 - Overseas International Pool': 14,
  'UBA1 - Uncapped Batters': 15,
  'UWK1 - Uncapped Wicketkeepers': 16,
  'UAL1 - Uncapped All-Rounders': 17,
  'UFA1 - Uncapped Fast Bowlers': 18,
  'USP1 - Uncapped Spinners': 19,
  'DOM1 - Indian Domestic Batters': 20,
  'DOM2 - Indian Domestic All-Rounders': 21,
  'DOM3 - Indian Domestic Bowlers': 22,
  'OVS2 - Associate & Emerging Internationals': 23,
};

interface RoomTimerHandles {
  finalize: NodeJS.Timeout;
  goingOnce?: NodeJS.Timeout;
  goingTwice?: NodeJS.Timeout;
}

let ioInstance: SocketIOServer | null = null;
const roomLocks = new Map<string, Promise<unknown>>();
const roomTimers = new Map<string, RoomTimerHandles>();
const roomOnlineUsers = new Map<string, Map<string, Set<string>>>();
const roomLastOutcome = new Map<string, AuctionOutcomeBanner>();

export function attachSocketServer(io: SocketIOServer) {
  ioInstance = io;
}

export function trackUserSocketJoin(roomCode: string, userUid: string, socketId: string) {
  const code = roomCode.toUpperCase();
  let roomMap = roomOnlineUsers.get(code);
  if (!roomMap) {
    roomMap = new Map();
    roomOnlineUsers.set(code, roomMap);
  }
  let sockets = roomMap.get(userUid);
  if (!sockets) {
    sockets = new Set();
    roomMap.set(userUid, sockets);
  }
  sockets.add(socketId);
}

export function trackUserSocketLeave(roomCode: string, userUid: string, socketId: string) {
  const code = roomCode.toUpperCase();
  const roomMap = roomOnlineUsers.get(code);
  if (!roomMap) return;
  const sockets = roomMap.get(userUid);
  if (sockets) {
    sockets.delete(socketId);
    if (sockets.size === 0) {
      roomMap.delete(userUid);
    }
  }
  if (roomMap.size === 0) {
    roomOnlineUsers.delete(code);
  }
}

export function isUserOnlineInRoom(roomCode: string, userUid: string): boolean {
  const roomMap = roomOnlineUsers.get(roomCode.toUpperCase());
  const sockets = roomMap?.get(userUid);
  return Boolean(sockets && sockets.size > 0);
}

export async function withRoomLock<T>(roomCode: string, fn: () => Promise<T>): Promise<T> {
  const key = roomCode.toUpperCase();
  const prev = roomLocks.get(key) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => gate);
  roomLocks.set(key, chained);

  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (roomLocks.get(key) === chained) {
      roomLocks.delete(key);
    }
  }
}

export function clearRoomTimer(roomCode: string) {
  const key = roomCode.toUpperCase();
  const handles = roomTimers.get(key);
  if (handles) {
    clearTimeout(handles.finalize);
    if (handles.goingOnce) clearTimeout(handles.goingOnce);
    if (handles.goingTwice) clearTimeout(handles.goingTwice);
    roomTimers.delete(key);
  }
}

export function emitRoomNotification(
  roomCode: string,
  payload: Omit<RoomNotificationBanner, 'id' | 'createdAt'>,
) {
  if (!ioInstance) return;
  const notification: RoomNotificationBanner = {
    ...payload,
    id: `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    createdAt: new Date().toISOString(),
  };
  ioInstance.to(`room:${roomCode.toUpperCase()}`).emit('room:notification', notification);
}

export async function recordAuctionEvent(params: {
  roomId: number;
  roomCode: string;
  eventType: AuctionEventType;
  roundNumber: number;
  lotNumber: number;
  playerId?: number | null;
  playerName?: string | null;
  teamCode?: TeamCode | null;
  actorName?: string | null;
  amountLakhs?: number | null;
  commentary: string;
  mirrorToChat?: boolean;
}): Promise<AuctionEventEntry> {
  const [inserted] = await db
    .insert(auctionEvents)
    .values({
      roomId: params.roomId,
      eventType: params.eventType,
      roundNumber: params.roundNumber,
      lotNumber: params.lotNumber,
      playerId: params.playerId ?? null,
      playerName: params.playerName ?? null,
      teamCode: params.teamCode ?? null,
      actorName: params.actorName ?? null,
      amountLakhs: params.amountLakhs ?? null,
      commentary: params.commentary,
    })
    .returning();

  const entry: AuctionEventEntry = {
    id: inserted.id,
    eventType: inserted.eventType as AuctionEventType,
    roundNumber: inserted.roundNumber,
    lotNumber: inserted.lotNumber,
    playerId: inserted.playerId,
    playerName: inserted.playerName,
    teamCode: isValidTeamCode(inserted.teamCode) ? inserted.teamCode : null,
    actorName: inserted.actorName,
    amountLakhs: inserted.amountLakhs,
    commentary: inserted.commentary,
    createdAt: inserted.createdAt.toISOString(),
  };

  if (params.mirrorToChat) {
    const [sysMsg] = await db
      .insert(roomChatMessages)
      .values({
        roomId: params.roomId,
        senderUid: null,
        senderName: 'Auctioneer Stage',
        teamCode: params.teamCode ?? null,
        isSpectator: false,
        isSystem: true,
        message: params.commentary,
        isDeleted: false,
      })
      .returning();

    if (ioInstance) {
      ioInstance.to(`room:${params.roomCode.toUpperCase()}`).emit('chat:message', {
        id: sysMsg.id,
        senderUid: null,
        senderName: sysMsg.senderName,
        teamCode: isValidTeamCode(sysMsg.teamCode) ? sysMsg.teamCode : null,
        isSpectator: false,
        isSystem: true,
        message: sysMsg.message,
        isDeleted: false,
        createdAt: sysMsg.createdAt.toISOString(),
      } satisfies ChatMessageEntry);
    }
  }

  if (ioInstance) {
    ioInstance.to(`room:${params.roomCode.toUpperCase()}`).emit('auction:event', entry);
  }

  return entry;
}

async function emitCountdownCallout(roomCode: string, phase: 'GOING_ONCE' | 'GOING_TWICE') {
  const code = roomCode.toUpperCase();
  await withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room || room.status !== 'LIVE' || !room.currentPlayerId || !room.timerEndsAt) return;
    const msLeft = room.timerEndsAt.getTime() - Date.now();
    // Ensure timer wasn't reset by a fresh bid
    if (phase === 'GOING_ONCE' && msLeft > 4600) return;
    if (phase === 'GOING_TWICE' && msLeft > 2600) return;
    if (msLeft <= 200) return;

    const [playerRow] = await db
      .select({ name: players.name })
      .from(players)
      .where(eq(players.id, room.currentPlayerId))
      .limit(1);
    if (!playerRow) return;

    const teamCode = isValidTeamCode(room.currentHighestTeamCode)
      ? room.currentHighestTeamCode
      : null;

    const commentary =
      phase === 'GOING_ONCE'
        ? commentaryGoingOnce(playerRow.name, teamCode, room.currentBidLakhs)
        : commentaryGoingTwice(playerRow.name, teamCode, room.currentBidLakhs);

    await recordAuctionEvent({
      roomId: room.id,
      roomCode: code,
      eventType: phase,
      roundNumber: room.currentRound,
      lotNumber: room.currentLotNumber,
      playerId: room.currentPlayerId,
      playerName: playerRow.name,
      teamCode,
      amountLakhs: room.currentBidLakhs > 0 ? room.currentBidLakhs : null,
      commentary,
    });
    await broadcastRoomSnapshot(code);
  });
}

function scheduleRoomTimer(roomCode: string, timerEndsAt: Date) {
  const key = roomCode.toUpperCase();
  clearRoomTimer(key);
  const delayMs = Math.max(50, timerEndsAt.getTime() - Date.now());

  const handles: RoomTimerHandles = {
    finalize: setTimeout(() => {
      roomTimers.delete(key);
      void finalizeCurrentLotInternal(key, false).catch((err) => {
        console.error(`Auto-finalize timer error for room ${key}:`, err);
      });
    }, delayMs),
  };

  if (delayMs > 4200) {
    handles.goingOnce = setTimeout(() => {
      void emitCountdownCallout(key, 'GOING_ONCE').catch(() => {});
    }, delayMs - 4000);
  }
  if (delayMs > 2200) {
    handles.goingTwice = setTimeout(() => {
      void emitCountdownCallout(key, 'GOING_TWICE').catch(() => {});
    }, delayMs - 2000);
  }

  roomTimers.set(key, handles);
}

export async function broadcastRoomSnapshot(roomCode: string) {
  if (!ioInstance) return;
  try {
    const snapshot = await getRoomSnapshot(roomCode);
    if (snapshot) {
      ioInstance.to(`room:${snapshot.code}`).emit('room:state', snapshot);
    }
  } catch (err) {
    console.error(`Broadcast failed for room ${roomCode}:`, err);
  }
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

function sanitizeRules(input: Partial<RoomRulesConfig> = {}): RoomRulesConfig {
  const startingPurseLakhs = Math.min(
    50000,
    Math.max(1000, Math.round(Number(input.startingPurseLakhs ?? 12500))),
  );
  const maxSquadSize = Math.min(35, Math.max(11, Math.round(Number(input.maxSquadSize ?? 25))));
  const minSquadSize = Math.min(
    maxSquadSize,
    Math.max(1, Math.round(Number(input.minSquadSize ?? 18))),
  );
  const maxOverseas = Math.min(
    maxSquadSize,
    Math.max(0, Math.round(Number(input.maxOverseas ?? 8))),
  );
  const minIndian = Math.min(
    maxSquadSize,
    Math.max(0, Math.round(Number(input.minIndian ?? 12))),
  );
  const countdownSeconds = Math.min(
    60,
    Math.max(5, Math.round(Number(input.countdownSeconds ?? 15))),
  );
  const incrementMode: IncrementMode = input.incrementMode === 'FIXED' ? 'FIXED' : 'SLAB';
  const fixedIncrementLakhs = Math.min(
    500,
    Math.max(5, Math.round(Number(input.fixedIncrementLakhs ?? 25))),
  );
  const minBasePriceLakhs = Math.min(
    200,
    Math.max(20, Math.round(Number(input.minBasePriceLakhs ?? 20))),
  );
  const selectionOrderMode: SelectionOrderMode = VALID_SELECTION_MODES.has(
    input.selectionOrderMode as SelectionOrderMode,
  )
    ? (input.selectionOrderMode as SelectionOrderMode)
    : 'SET_PRIORITY';
  const teamAssignmentMode: TeamAssignmentMode =
    input.teamAssignmentMode === 'HOST_ASSIGN' ? 'HOST_ASSIGN' : 'SELF_SELECT';

  const rawRoles = Array.isArray(input.enabledRoles) ? input.enabledRoles : [];
  const enabledRoles = rawRoles.filter((r): r is PlayerRole => VALID_ROLES.has(r as PlayerRole));
  const finalRoles: PlayerRole[] =
    enabledRoles.length > 0
      ? Array.from(new Set(enabledRoles))
      : ['Batsman', 'Bowler', 'All-Rounder', 'Wicketkeeper'];

  const rawCats = Array.isArray(input.enabledCategories) ? input.enabledCategories : [];
  const enabledCats = rawCats.filter((c): c is DetailedPlayerCategory =>
    VALID_DETAILED_CATEGORIES.has(c as DetailedPlayerCategory),
  );
  const finalCategories: DetailedPlayerCategory[] =
    enabledCats.length > 0 ? Array.from(new Set(enabledCats)) : [...ALL_DETAILED_CATEGORIES];

  const tradingDurationMinutes = Math.min(
    120,
    Math.max(2, Math.round(Number(input.tradingDurationMinutes ?? 15))),
  );
  const maxTradesPerTeam = Math.min(
    20,
    Math.max(1, Math.round(Number(input.maxTradesPerTeam ?? 5))),
  );
  const allowCashTrades =
    input.allowCashTrades === undefined ? true : Boolean(input.allowCashTrades);
  const allowMultiPlayerTrades =
    input.allowMultiPlayerTrades === undefined ? true : Boolean(input.allowMultiPlayerTrades);
  const requireHostTradeApproval = Boolean(input.requireHostTradeApproval ?? false);

  return {
    startingPurseLakhs,
    maxSquadSize,
    minSquadSize,
    maxOverseas,
    minIndian,
    countdownSeconds,
    incrementMode,
    fixedIncrementLakhs,
    minBasePriceLakhs,
    selectionOrderMode,
    enabledRoles: finalRoles,
    enabledCategories: finalCategories,
    teamAssignmentMode,
    tradingDurationMinutes,
    maxTradesPerTeam,
    allowCashTrades,
    allowMultiPlayerTrades,
    requireHostTradeApproval,
  };
}

function sortPlayersByMode(
  list: Array<typeof players.$inferSelect>,
  mode: SelectionOrderMode,
): Array<typeof players.$inferSelect> {
  const roleOrder: Record<string, number> = {
    Batsman: 1,
    Wicketkeeper: 2,
    'All-Rounder': 3,
    Bowler: 4,
  };
  return [...list].sort((a, b) => {
    if (mode === 'BASE_PRICE_DESC') {
      if (b.basePriceLakhs !== a.basePriceLakhs) return b.basePriceLakhs - a.basePriceLakhs;
      const pa = SET_PRIORITY[a.auctionSet] ?? 99;
      const pb = SET_PRIORITY[b.auctionSet] ?? 99;
      if (pa !== pb) return pa - pb;
      return a.id - b.id;
    }
    if (mode === 'ROLE_GROUPED') {
      const ra = roleOrder[a.role] ?? 9;
      const rb = roleOrder[b.role] ?? 9;
      if (ra !== rb) return ra - rb;
      if (b.basePriceLakhs !== a.basePriceLakhs) return b.basePriceLakhs - a.basePriceLakhs;
      return a.id - b.id;
    }
    // SET_PRIORITY or CUSTOM default seed
    const pa = SET_PRIORITY[a.auctionSet] ?? 99;
    const pb = SET_PRIORITY[b.auctionSet] ?? 99;
    if (pa !== pb) return pa - pb;
    if (b.basePriceLakhs !== a.basePriceLakhs) return b.basePriceLakhs - a.basePriceLakhs;
    return a.id - b.id;
  });
}

async function seedRoomPlayerPool(
  roomId: number,
  rules: Pick<
    RoomRulesConfig,
    'enabledRoles' | 'enabledCategories' | 'minBasePriceLakhs' | 'selectionOrderMode'
  >,
) {
  await ensurePlayersSeeded();
  const activePlayers = await db
    .select()
    .from(players)
    .where(and(eq(players.isActive, true), inArray(players.role, rules.enabledRoles)))
    .orderBy(asc(players.id));

  const catSet = new Set(rules.enabledCategories);
  const filtered = activePlayers.filter(
    (p) =>
      catSet.has(p.detailedCategory as DetailedPlayerCategory) &&
      p.basePriceLakhs >= rules.minBasePriceLakhs,
  );
  const sourceList = filtered.length > 0 ? filtered : activePlayers;
  const sorted = sortPlayersByMode(sourceList, rules.selectionOrderMode);

  await db.delete(roomPlayerStates).where(eq(roomPlayerStates.roomId, roomId));

  const chunkSize = 80;
  for (let i = 0; i < sorted.length; i += chunkSize) {
    const slice = sorted.slice(i, i + chunkSize).map((p, idx) => ({
      roomId,
      playerId: p.id,
      status: 'PENDING',
      lotOrder: i + idx + 1,
      roundNumber: 1,
    }));
    await db.insert(roomPlayerStates).values(slice);
  }
}

export async function createAuctionRoom(params: {
  hostUid: string;
  hostDisplayName: string;
  roomName: string;
  rules?: Partial<RoomRulesConfig>;
  hostTeamCode?: TeamCode | null;
}): Promise<RoomSnapshot> {
  await ensurePlayersSeeded();
  const cleanName = params.roomName.trim().slice(0, 64) || 'IPL 2027 Mega Auction';
  const cleanDisplayName = params.hostDisplayName.trim().slice(0, 40) || 'Auction Host';
  const rules = sanitizeRules(params.rules);
  const hostTeam = isValidTeamCode(params.hostTeamCode) ? params.hostTeamCode : null;

  let code = generateRoomCode();
  for (let attempt = 0; attempt < 5; attempt++) {
    const existing = await db
      .select({ id: auctionRooms.id })
      .from(auctionRooms)
      .where(eq(auctionRooms.code, code))
      .limit(1);
    if (existing.length === 0) break;
    code = generateRoomCode();
  }

  try {
    const [room] = await db
      .insert(auctionRooms)
      .values({
        code,
        name: cleanName,
        hostUid: params.hostUid,
        status: 'LOBBY',
        teamAssignmentMode: rules.teamAssignmentMode,
        startingPurseLakhs: rules.startingPurseLakhs,
        maxSquadSize: rules.maxSquadSize,
        minSquadSize: rules.minSquadSize,
        maxOverseas: rules.maxOverseas,
        minIndian: rules.minIndian,
        countdownSeconds: rules.countdownSeconds,
        incrementMode: rules.incrementMode,
        fixedIncrementLakhs: rules.fixedIncrementLakhs,
        minBasePriceLakhs: rules.minBasePriceLakhs,
        selectionOrderMode: rules.selectionOrderMode,
        enabledRoles: rules.enabledRoles,
        enabledCategories: rules.enabledCategories,
        tradingDurationMinutes: rules.tradingDurationMinutes,
        maxTradesPerTeam: rules.maxTradesPerTeam,
        allowCashTrades: rules.allowCashTrades,
        allowMultiPlayerTrades: rules.allowMultiPlayerTrades,
        requireHostTradeApproval: rules.requireHostTradeApproval,
      })
      .returning();

    await db.insert(roomParticipants).values({
      roomId: room.id,
      userUid: params.hostUid,
      displayName: cleanDisplayName,
      teamCode: hostTeam,
      isReady: Boolean(hostTeam),
      isHost: true,
      isSpectator: false,
      isChatMuted: false,
      remainingPurseLakhs: rules.startingPurseLakhs,
      tradeCashNetLakhs: 0,
      hasPassedCurrent: false,
    });

    await seedRoomPlayerPool(room.id, rules);

    const snapshot = await getRoomSnapshot(room.code);
    if (!snapshot) throw new Error('Failed to load newly created room.');
    return snapshot;
  } catch (error) {
    console.error('Database error in createAuctionRoom:', error);
    throw new Error('Failed to create auction room.', { cause: error });
  }
}

export async function listUserRooms(userUid: string): Promise<RoomSummary[]> {
  try {
    const memberships = await db
      .select({
        roomId: roomParticipants.roomId,
        teamCode: roomParticipants.teamCode,
        isHost: roomParticipants.isHost,
        isSpectator: roomParticipants.isSpectator,
        roomCode: auctionRooms.code,
        roomName: auctionRooms.name,
        status: auctionRooms.status,
        startingPurseLakhs: auctionRooms.startingPurseLakhs,
        createdAt: auctionRooms.createdAt,
      })
      .from(roomParticipants)
      .innerJoin(auctionRooms, eq(roomParticipants.roomId, auctionRooms.id))
      .where(eq(roomParticipants.userUid, userUid))
      .orderBy(desc(auctionRooms.createdAt));

    if (memberships.length === 0) return [];

    const roomIds = memberships.map((m) => m.roomId);

    const participantCounts = await db
      .select({
        roomId: roomParticipants.roomId,
        total: sql<number>`count(*)::int`,
      })
      .from(roomParticipants)
      .where(and(inArray(roomParticipants.roomId, roomIds), eq(roomParticipants.isSpectator, false)))
      .groupBy(roomParticipants.roomId);

    const soldCounts = await db
      .select({
        roomId: roomPlayerStates.roomId,
        total: sql<number>`count(*)::int`,
      })
      .from(roomPlayerStates)
      .where(and(inArray(roomPlayerStates.roomId, roomIds), eq(roomPlayerStates.status, 'SOLD')))
      .groupBy(roomPlayerStates.roomId);

    const pMap = new Map(participantCounts.map((r) => [r.roomId, r.total]));
    const sMap = new Map(soldCounts.map((r) => [r.roomId, r.total]));

    return memberships.map((m) => ({
      id: m.roomId,
      code: m.roomCode,
      name: m.roomName,
      status: m.status as RoomStatus,
      isHost: m.isHost,
      isSpectator: m.isSpectator,
      myTeamCode: isValidTeamCode(m.teamCode) ? m.teamCode : null,
      participantCount: pMap.get(m.roomId) ?? 1,
      soldCount: sMap.get(m.roomId) ?? 0,
      startingPurseLakhs: m.startingPurseLakhs,
      createdAt: m.createdAt.toISOString(),
    }));
  } catch (error) {
    console.error('Database error in listUserRooms:', error);
    throw new Error('Failed to load auction rooms.', { cause: error });
  }
}

export async function joinAuctionRoom(params: {
  roomCode: string;
  userUid: string;
  displayName: string;
  asSpectator?: boolean;
}): Promise<RoomSnapshot> {
  const code = params.roomCode.trim().toUpperCase();
  const cleanDisplayName = params.displayName.trim().slice(0, 40) || 'Team Owner';
  const asSpectator = Boolean(params.asSpectator);

  return withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) {
      throw new Error('Auction room not found. Check the 6-character room code.');
    }

    const existing = await db
      .select()
      .from(roomParticipants)
      .where(and(eq(roomParticipants.roomId, room.id), eq(roomParticipants.userUid, params.userUid)))
      .limit(1);

    if (existing.length > 0) {
      const updates: Partial<typeof roomParticipants.$inferInsert> = {};
      if (cleanDisplayName && cleanDisplayName !== existing[0].displayName) {
        updates.displayName = cleanDisplayName;
      }
      // Allow switching between owner and spectator only in LOBBY (never for the host)
      if (room.status === 'LOBBY' && !existing[0].isHost && existing[0].isSpectator !== asSpectator) {
        if (!asSpectator) {
          const owners = await db
            .select({ id: roomParticipants.id })
            .from(roomParticipants)
            .where(and(eq(roomParticipants.roomId, room.id), eq(roomParticipants.isSpectator, false)));
          if (owners.length >= 10) {
            throw new Error('All 10 franchise owner seats are full. You can watch in Spectator Mode.');
          }
        }
        updates.isSpectator = asSpectator;
        if (asSpectator) {
          updates.teamCode = null;
          updates.isReady = false;
        }
      }
      if (Object.keys(updates).length > 0) {
        await db
          .update(roomParticipants)
          .set(updates)
          .where(eq(roomParticipants.id, existing[0].id));
      }
    } else {
      if (!asSpectator) {
        const currentOwners = await db
          .select({ id: roomParticipants.id })
          .from(roomParticipants)
          .where(and(eq(roomParticipants.roomId, room.id), eq(roomParticipants.isSpectator, false)));

        if (currentOwners.length >= 10) {
          throw new Error(
            'All 10 franchise owner seats are full. Choose "Watch as Spectator" to follow live.',
          );
        }
        if (room.status !== 'LOBBY') {
          throw new Error(
            'This auction has already started. Join as a Spectator to watch live!',
          );
        }
      }

      await db.insert(roomParticipants).values({
        roomId: room.id,
        userUid: params.userUid,
        displayName: cleanDisplayName,
        teamCode: null,
        isReady: false,
        isHost: room.hostUid === params.userUid,
        isSpectator: room.hostUid === params.userUid ? false : asSpectator,
        isChatMuted: false,
        remainingPurseLakhs: room.startingPurseLakhs,
        hasPassedCurrent: false,
      });
    }

    await broadcastRoomSnapshot(code);
    const snapshot = await getRoomSnapshot(code);
    if (!snapshot) throw new Error('Failed to load room.');
    return snapshot;
  });
}

export async function selectOrAssignFranchise(params: {
  roomCode: string;
  actorUid: string;
  teamCode: TeamCode | null;
  targetUserUid?: string;
}): Promise<RoomSnapshot> {
  const code = params.roomCode.trim().toUpperCase();

  return withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) throw new Error('Room not found.');
    if (room.status !== 'LOBBY') {
      throw new Error('Franchise selections are locked once the auction starts.');
    }

    const targetUid = params.targetUserUid || params.actorUid;
    const isHost = room.hostUid === params.actorUid;

    if (targetUid !== params.actorUid && !isHost) {
      throw new Error('Only the room host can assign franchises to other participants.');
    }
    if (room.teamAssignmentMode === 'HOST_ASSIGN' && !isHost) {
      throw new Error('This room uses Host Assignment mode. Ask the host to assign your franchise.');
    }

    if (params.teamCode !== null && !isValidTeamCode(params.teamCode)) {
      throw new Error('Invalid IPL franchise selected.');
    }

    const participants = await db
      .select()
      .from(roomParticipants)
      .where(eq(roomParticipants.roomId, room.id));

    const target = participants.find((p) => p.userUid === targetUid);
    if (!target) {
      throw new Error('Participant not found in this room.');
    }
    if (target.isSpectator) {
      throw new Error('Spectators cannot claim or be assigned an IPL franchise.');
    }

    if (params.teamCode !== null) {
      const takenBy = participants.find(
        (p) => p.teamCode === params.teamCode && p.userUid !== targetUid,
      );
      if (takenBy) {
        throw new Error(`${params.teamCode} is already claimed by ${takenBy.displayName}.`);
      }
    }

    await db
      .update(roomParticipants)
      .set({
        teamCode: params.teamCode,
        isReady: params.teamCode ? target.isReady : false,
      })
      .where(eq(roomParticipants.id, target.id));

    await broadcastRoomSnapshot(code);
    const snapshot = await getRoomSnapshot(code);
    if (!snapshot) throw new Error('Room not found.');
    return snapshot;
  });
}

export async function toggleParticipantReady(params: {
  roomCode: string;
  userUid: string;
  isReady: boolean;
}): Promise<RoomSnapshot> {
  const code = params.roomCode.trim().toUpperCase();

  return withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) throw new Error('Room not found.');
    if (room.status !== 'LOBBY') throw new Error('Auction has already started.');

    const [participant] = await db
      .select()
      .from(roomParticipants)
      .where(and(eq(roomParticipants.roomId, room.id), eq(roomParticipants.userUid, params.userUid)))
      .limit(1);

    if (!participant) throw new Error('You are not a member of this room.');
    if (participant.isSpectator) {
      throw new Error('Spectators do not need to mark ready.');
    }
    if (params.isReady && !participant.teamCode) {
      throw new Error('Select an IPL franchise before marking ready.');
    }

    await db
      .update(roomParticipants)
      .set({ isReady: params.isReady })
      .where(eq(roomParticipants.id, participant.id));

    await broadcastRoomSnapshot(code);
    const snapshot = await getRoomSnapshot(code);
    if (!snapshot) throw new Error('Room not found.');
    return snapshot;
  });
}

export interface UpdateHostSettingsResult {
  room?: RoomSnapshot;
  requiresConfirmation?: boolean;
  warnings?: string[];
  summary?: string;
}

export async function updateHostSettings(params: {
  roomCode: string;
  hostUid: string;
  rules: Partial<RoomRulesConfig>;
  confirmImpact?: boolean;
}): Promise<UpdateHostSettingsResult> {
  const code = params.roomCode.trim().toUpperCase();

  return withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) throw new Error('Room not found.');
    if (room.hostUid !== params.hostUid) {
      throw new Error('Only the room host can modify global auction settings.');
    }

    const currentRules: RoomRulesConfig = {
      startingPurseLakhs: room.startingPurseLakhs,
      maxSquadSize: room.maxSquadSize,
      minSquadSize: room.minSquadSize,
      maxOverseas: room.maxOverseas,
      minIndian: room.minIndian,
      countdownSeconds: room.countdownSeconds,
      incrementMode: room.incrementMode as IncrementMode,
      fixedIncrementLakhs: room.fixedIncrementLakhs,
      minBasePriceLakhs: room.minBasePriceLakhs,
      selectionOrderMode: (room.selectionOrderMode as SelectionOrderMode) || 'SET_PRIORITY',
      enabledRoles: (room.enabledRoles as PlayerRole[]) || [
        'Batsman',
        'Bowler',
        'All-Rounder',
        'Wicketkeeper',
      ],
      enabledCategories: (room.enabledCategories as DetailedPlayerCategory[]) || [
        ...ALL_DETAILED_CATEGORIES,
      ],
      teamAssignmentMode: room.teamAssignmentMode as TeamAssignmentMode,
      tradingDurationMinutes: room.tradingDurationMinutes,
      maxTradesPerTeam: room.maxTradesPerTeam,
      allowCashTrades: room.allowCashTrades,
      allowMultiPlayerTrades: room.allowMultiPlayerTrades,
      requireHostTradeApproval: room.requireHostTradeApproval,
    };

    const merged = sanitizeRules({
      ...currentRules,
      ...params.rules,
      // Pool category filters can only be changed before the auction starts
      enabledRoles:
        room.status === 'LOBBY'
          ? (params.rules.enabledRoles ?? currentRules.enabledRoles)
          : currentRules.enabledRoles,
      enabledCategories:
        room.status === 'LOBBY'
          ? (params.rules.enabledCategories ?? currentRules.enabledCategories)
          : currentRules.enabledCategories,
    });

    const participantRows = await db
      .select()
      .from(roomParticipants)
      .where(and(eq(roomParticipants.roomId, room.id), eq(roomParticipants.isSpectator, false)));

    const soldStates = await db
      .select({
        state: roomPlayerStates,
        player: players,
      })
      .from(roomPlayerStates)
      .innerJoin(players, eq(roomPlayerStates.playerId, players.id))
      .where(and(eq(roomPlayerStates.roomId, room.id), eq(roomPlayerStates.status, 'SOLD')));

    // Compute per-team current squad counts & overseas counts
    const squadCounts = new Map<string, { total: number; overseas: number }>();
    for (const row of soldStates) {
      const tc = row.state.soldToTeamCode;
      if (!tc) continue;
      const entry = squadCounts.get(tc) ?? { total: 0, overseas: 0 };
      entry.total++;
      if (row.player.isOverseas) entry.overseas++;
      squadCounts.set(tc, entry);
    }

    const purseDelta = merged.startingPurseLakhs - room.startingPurseLakhs;
    const warnings: string[] = [];

    // Hard guards: never invalidate completed transactions
    for (const p of participantRows) {
      const nextRemaining = p.remainingPurseLakhs + purseDelta;
      if (nextRemaining < 0) {
        throw new Error(
          `Cannot lower starting purse to ₹${(merged.startingPurseLakhs / 100).toFixed(2)} Cr because ${p.teamCode || p.displayName} has already spent more than that.`,
        );
      }
      if (p.teamCode) {
        const counts = squadCounts.get(p.teamCode) ?? { total: 0, overseas: 0 };
        if (merged.maxSquadSize < counts.total) {
          throw new Error(
            `Cannot set Max Squad Size to ${merged.maxSquadSize}: ${p.teamCode} already owns ${counts.total} players.`,
          );
        }
        if (merged.maxOverseas < counts.overseas) {
          throw new Error(
            `Cannot set Max Overseas to ${merged.maxOverseas}: ${p.teamCode} already owns ${counts.overseas} overseas players.`,
          );
        }
      }
    }

    const changes: Record<string, { from: unknown; to: unknown }> = {};
    const changeLabels: string[] = [];

    const track = (key: keyof RoomRulesConfig, label: string, fmt?: (v: unknown) => string) => {
      const prevVal = currentRules[key];
      const nextVal = merged[key];
      if (JSON.stringify(prevVal) !== JSON.stringify(nextVal)) {
        changes[key] = { from: prevVal, to: nextVal };
        const f = fmt ?? ((v: unknown) => String(v));
        changeLabels.push(`${label}: ${f(prevVal)} → ${f(nextVal)}`);
      }
    };

    const fmtCr = (v: unknown) => `₹${(Number(v) / 100).toFixed(2)} Cr`;
    const fmtL = (v: unknown) => `₹${Number(v)} L`;

    track('startingPurseLakhs', 'Starting Purse', fmtCr);
    track('maxSquadSize', 'Max Squad');
    track('minSquadSize', 'Min Squad');
    track('maxOverseas', 'Max Overseas');
    track('minIndian', 'Min Indian');
    track('countdownSeconds', 'Timer', (v) => `${v}s`);
    track('incrementMode', 'Increment Mode');
    track('fixedIncrementLakhs', 'Fixed Increment', fmtL);
    track('minBasePriceLakhs', 'Min Base Price', fmtL);
    track('selectionOrderMode', 'Queue Order');
    track('teamAssignmentMode', 'Team Assignment');
    track('enabledCategories', 'Player Categories', (v) => `${(v as string[]).length} enabled`);
    track('tradingDurationMinutes', 'Trade Window', (v) => `${v}m`);
    track('maxTradesPerTeam', 'Max Trades/Team');
    track('allowCashTrades', 'Cash Trades', (v) => (v ? 'ON' : 'OFF'));
    track('allowMultiPlayerTrades', 'Multi-Player Trades', (v) => (v ? 'ON' : 'OFF'));
    track('requireHostTradeApproval', 'Host Trade Approval', (v) => (v ? 'Required' : 'Off'));

    if (Object.keys(changes).length === 0) {
      const snap = await getRoomSnapshot(code);
      if (!snap) throw new Error('Room not found.');
      return { room: snap };
    }

    // Impact warnings when auction has already started or sales exist
    if (room.status !== 'LOBBY') {
      if (purseDelta !== 0) {
        warnings.push(
          `Starting purse will shift by ${purseDelta > 0 ? '+' : ''}${(purseDelta / 100).toFixed(2)} Cr, adjusting every franchise's remaining purse immediately.`,
        );
      }
      if (changes.maxSquadSize || changes.minSquadSize || changes.maxOverseas || changes.minIndian) {
        warnings.push(
          'Squad composition limits are changing mid-auction and will immediately affect bidding eligibility.',
        );
      }
      if (changes.selectionOrderMode) {
        warnings.push(
          'All remaining upcoming (PENDING) players in the queue will be re-sorted immediately.',
        );
      }
      if (changes.minBasePriceLakhs) {
        warnings.push(
          'Minimum base price rule updated for remaining lots (already completed sales remain untouched).',
        );
      }
    }

    if (warnings.length > 0 && !params.confirmImpact) {
      return {
        requiresConfirmation: true,
        warnings,
        summary: changeLabels.join(' · '),
      };
    }

    const hostRow = participantRows.find((p) => p.userUid === params.hostUid);
    const hostName = hostRow?.displayName || 'Auction Host';
    const summaryText = changeLabels.join(' · ');

    await db.transaction(async (tx) => {
      await tx
        .update(auctionRooms)
        .set({
          startingPurseLakhs: merged.startingPurseLakhs,
          maxSquadSize: merged.maxSquadSize,
          minSquadSize: merged.minSquadSize,
          maxOverseas: merged.maxOverseas,
          minIndian: merged.minIndian,
          countdownSeconds: merged.countdownSeconds,
          incrementMode: merged.incrementMode,
          fixedIncrementLakhs: merged.fixedIncrementLakhs,
          minBasePriceLakhs: merged.minBasePriceLakhs,
          selectionOrderMode: merged.selectionOrderMode,
          enabledRoles: merged.enabledRoles,
          enabledCategories: merged.enabledCategories,
          teamAssignmentMode: merged.teamAssignmentMode,
          tradingDurationMinutes: merged.tradingDurationMinutes,
          maxTradesPerTeam: merged.maxTradesPerTeam,
          allowCashTrades: merged.allowCashTrades,
          allowMultiPlayerTrades: merged.allowMultiPlayerTrades,
          requireHostTradeApproval: merged.requireHostTradeApproval,
          updatedAt: new Date(),
        })
        .where(eq(auctionRooms.id, room.id));

      if (purseDelta !== 0) {
        for (const p of participantRows) {
          await tx
            .update(roomParticipants)
            .set({ remainingPurseLakhs: p.remainingPurseLakhs + purseDelta })
            .where(eq(roomParticipants.id, p.id));
        }
      }

      await tx.insert(roomSettingsHistory).values({
        roomId: room.id,
        changedByUid: params.hostUid,
        changedByName: hostName,
        summary: summaryText,
        changesJson: changes,
        warningAcknowledged: warnings.length > 0,
      });
    });

    // Reseed pool in LOBBY if pool-defining criteria changed
    if (
      room.status === 'LOBBY' &&
      (changes.enabledRoles ||
        changes.enabledCategories ||
        changes.minBasePriceLakhs ||
        changes.selectionOrderMode)
    ) {
      await seedRoomPlayerPool(room.id, merged);
    } else if (room.status !== 'LOBBY' && changes.selectionOrderMode) {
      // Re-sort only remaining PENDING players mid-auction
      const pendingRows = await db
        .select({ state: roomPlayerStates, player: players })
        .from(roomPlayerStates)
        .innerJoin(players, eq(roomPlayerStates.playerId, players.id))
        .where(and(eq(roomPlayerStates.roomId, room.id), eq(roomPlayerStates.status, 'PENDING')));

      const sortedPlayers = sortPlayersByMode(
        pendingRows.map((r) => r.player),
        merged.selectionOrderMode,
      );
      const stateByPlayer = new Map(pendingRows.map((r) => [r.player.id, r.state.id]));
      const baseOrder = room.currentLotNumber + 1;
      for (let i = 0; i < sortedPlayers.length; i++) {
        const sid = stateByPlayer.get(sortedPlayers[i].id);
        if (sid) {
          await db
            .update(roomPlayerStates)
            .set({ lotOrder: baseOrder + i })
            .where(eq(roomPlayerStates.id, sid));
        }
      }
    }

    await recordAuctionEvent({
      roomId: room.id,
      roomCode: code,
      eventType: 'SETTINGS_UPDATED',
      roundNumber: room.currentRound,
      lotNumber: room.currentLotNumber,
      actorName: hostName,
      commentary: `Host updated auction settings: ${summaryText}`,
      mirrorToChat: true,
    });

    emitRoomNotification(code, {
      kind: 'SETTINGS',
      title: 'Auction Settings Updated by Host',
      message: summaryText,
    });

    await broadcastRoomSnapshot(code);
    const snapshot = await getRoomSnapshot(code);
    if (!snapshot) throw new Error('Room not found.');
    return { room: snapshot };
  });
}

export async function updateLobbyRules(params: {
  roomCode: string;
  hostUid: string;
  rules: Partial<RoomRulesConfig>;
}): Promise<RoomSnapshot> {
  const result = await updateHostSettings({
    ...params,
    confirmImpact: true,
  });
  if (!result.room) {
    throw new Error('Failed to update room rules.');
  }
  return result.room;
}

export async function reorderUpcomingQueue(params: {
  roomCode: string;
  hostUid: string;
  playerId: number;
  direction?: 'UP' | 'DOWN' | 'TOP' | 'BOTTOM';
  targetPosition?: number; // 1-indexed among pending players
}): Promise<RoomSnapshot> {
  const code = params.roomCode.trim().toUpperCase();

  return withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) throw new Error('Room not found.');
    if (room.hostUid !== params.hostUid) {
      throw new Error('Only the room host can reorder the upcoming player queue.');
    }

    const pendingRows = await db
      .select({ state: roomPlayerStates, playerName: players.name })
      .from(roomPlayerStates)
      .innerJoin(players, eq(roomPlayerStates.playerId, players.id))
      .where(and(eq(roomPlayerStates.roomId, room.id), eq(roomPlayerStates.status, 'PENDING')))
      .orderBy(asc(roomPlayerStates.lotOrder), asc(roomPlayerStates.id));

    const currentIdx = pendingRows.findIndex((r) => r.state.playerId === params.playerId);
    if (currentIdx === -1) {
      throw new Error('Only upcoming (PENDING) players can be reordered.');
    }

    let nextIdx = currentIdx;
    if (typeof params.targetPosition === 'number' && Number.isFinite(params.targetPosition)) {
      nextIdx = Math.max(0, Math.min(pendingRows.length - 1, Math.round(params.targetPosition) - 1));
    } else if (params.direction === 'TOP') {
      nextIdx = 0;
    } else if (params.direction === 'BOTTOM') {
      nextIdx = pendingRows.length - 1;
    } else if (params.direction === 'UP') {
      nextIdx = Math.max(0, currentIdx - 1);
    } else if (params.direction === 'DOWN') {
      nextIdx = Math.min(pendingRows.length - 1, currentIdx + 1);
    }

    if (nextIdx !== currentIdx) {
      const [moved] = pendingRows.splice(currentIdx, 1);
      pendingRows.splice(nextIdx, 0, moved);

      const baseOrder = Math.max(room.currentLotNumber + 1, 1);
      await db.transaction(async (tx) => {
        for (let i = 0; i < pendingRows.length; i++) {
          await tx
            .update(roomPlayerStates)
            .set({ lotOrder: baseOrder + i })
            .where(eq(roomPlayerStates.id, pendingRows[i].state.id));
        }
        await tx
          .update(auctionRooms)
          .set({ selectionOrderMode: 'CUSTOM', updatedAt: new Date() })
          .where(eq(auctionRooms.id, room.id));
      });

      await recordAuctionEvent({
        roomId: room.id,
        roomCode: code,
        eventType: 'QUEUE_REORDERED',
        roundNumber: room.currentRound,
        lotNumber: room.currentLotNumber,
        playerId: params.playerId,
        playerName: moved.playerName,
        commentary: `Host moved ${moved.playerName} to #${nextIdx + 1} in the upcoming auction queue.`,
      });

      emitRoomNotification(code, {
        kind: 'QUEUE',
        title: 'Upcoming Queue Updated',
        message: `${moved.playerName} moved to position #${nextIdx + 1} in the upcoming queue.`,
      });
    }

    await broadcastRoomSnapshot(code);
    const snapshot = await getRoomSnapshot(code);
    if (!snapshot) throw new Error('Room not found.');
    return snapshot;
  });
}

export async function hostSkipPendingPlayer(params: {
  roomCode: string;
  hostUid: string;
  playerId: number;
}): Promise<RoomSnapshot> {
  const code = params.roomCode.trim().toUpperCase();

  return withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) throw new Error('Room not found.');
    if (room.hostUid !== params.hostUid) {
      throw new Error('Only the room host can skip upcoming players.');
    }

    const [stateRow] = await db
      .select({ state: roomPlayerStates, playerName: players.name })
      .from(roomPlayerStates)
      .innerJoin(players, eq(roomPlayerStates.playerId, players.id))
      .where(
        and(
          eq(roomPlayerStates.roomId, room.id),
          eq(roomPlayerStates.playerId, params.playerId),
          eq(roomPlayerStates.status, 'PENDING'),
        ),
      )
      .limit(1);

    if (!stateRow) {
      throw new Error('Player is not in the upcoming pending queue.');
    }

    await db
      .update(roomPlayerStates)
      .set({ status: 'SKIPPED' })
      .where(eq(roomPlayerStates.id, stateRow.state.id));

    await recordAuctionEvent({
      roomId: room.id,
      roomCode: code,
      eventType: 'PLAYER_SKIPPED',
      roundNumber: room.currentRound,
      lotNumber: room.currentLotNumber,
      playerId: params.playerId,
      playerName: stateRow.playerName,
      commentary: `Host skipped ${stateRow.playerName} from the upcoming queue.`,
      mirrorToChat: true,
    });

    await broadcastRoomSnapshot(code);
    const snapshot = await getRoomSnapshot(code);
    if (!snapshot) throw new Error('Room not found.');
    return snapshot;
  });
}

export async function startAuction(roomCode: string, hostUid: string): Promise<RoomSnapshot> {
  const code = roomCode.trim().toUpperCase();

  return withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) throw new Error('Room not found.');
    if (room.hostUid !== hostUid) throw new Error('Only the room host can start the auction.');
    if (room.status !== 'LOBBY') throw new Error('Auction is already in progress or completed.');

    const participants = await db
      .select()
      .from(roomParticipants)
      .where(and(eq(roomParticipants.roomId, room.id), eq(roomParticipants.isSpectator, false)));

    const assigned = participants.filter((p) => Boolean(p.teamCode));
    if (assigned.length < 2) {
      throw new Error(
        'At least 2 human participants must select IPL franchises to start a multiplayer auction.',
      );
    }

    const notReady = assigned.filter((p) => !p.isReady);
    if (notReady.length > 0) {
      throw new Error(
        `Waiting for participants to mark Ready: ${notReady.map((p) => p.displayName).join(', ')}`,
      );
    }

    await db
      .update(auctionRooms)
      .set({
        status: 'LIVE',
        updatedAt: new Date(),
      })
      .where(eq(auctionRooms.id, room.id));

    await recordAuctionEvent({
      roomId: room.id,
      roomCode: code,
      eventType: 'AUCTION_STARTED',
      roundNumber: room.currentRound,
      lotNumber: 0,
      commentary: commentaryAuctionStarted(room.name, assigned.length),
      mirrorToChat: true,
    });

    await broadcastRoomSnapshot(code);
    const snapshot = await getRoomSnapshot(code);
    if (!snapshot) throw new Error('Room not found.');
    return snapshot;
  });
}

export async function bringNextPlayerOnBlock(
  roomCode: string,
  hostUid: string,
  specificPlayerId?: number,
): Promise<RoomSnapshot> {
  const code = roomCode.trim().toUpperCase();

  return withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) throw new Error('Room not found.');
    if (room.hostUid !== hostUid)
      throw new Error('Only the host auctioneer can present the next player.');
    if (room.status !== 'LIVE') {
      throw new Error('Auction must be LIVE to bring a player to the stage.');
    }
    if (room.currentPlayerId !== null) {
      throw new Error('A player is already on the auction block. Finish or skip them first.');
    }

    let nextStateRow;
    if (specificPlayerId) {
      const [found] = await db
        .select()
        .from(roomPlayerStates)
        .where(
          and(
            eq(roomPlayerStates.roomId, room.id),
            eq(roomPlayerStates.playerId, specificPlayerId),
            eq(roomPlayerStates.status, 'PENDING'),
          ),
        )
        .limit(1);
      if (!found) {
        throw new Error('Selected player is not pending in the auction pool (already sold or unsold).');
      }
      nextStateRow = found;
    } else {
      const [found] = await db
        .select()
        .from(roomPlayerStates)
        .where(and(eq(roomPlayerStates.roomId, room.id), eq(roomPlayerStates.status, 'PENDING')))
        .orderBy(asc(roomPlayerStates.lotOrder), asc(roomPlayerStates.id))
        .limit(1);
      if (!found) {
        throw new Error(
          'No pending players remain. Reopen unsold players for Round 2 or end the auction.',
        );
      }
      nextStateRow = found;
    }

    const [playerRow] = await db
      .select()
      .from(players)
      .where(eq(players.id, nextStateRow.playerId))
      .limit(1);
    if (!playerRow) throw new Error('Player record missing.');

    const nextLotNumber = room.currentLotNumber + 1;
    const timerEndsAt = new Date(Date.now() + room.countdownSeconds * 1000);
    roomLastOutcome.delete(code);

    await db.transaction(async (tx) => {
      await tx
        .update(roomPlayerStates)
        .set({ status: 'ON_BLOCK' })
        .where(eq(roomPlayerStates.id, nextStateRow.id));

      await tx
        .update(roomParticipants)
        .set({ hasPassedCurrent: false })
        .where(eq(roomParticipants.roomId, room.id));

      await tx
        .update(auctionRooms)
        .set({
          currentPlayerId: nextStateRow.playerId,
          currentLotNumber: nextLotNumber,
          currentBidLakhs: 0,
          currentHighestTeamCode: null,
          currentHighestBidderUid: null,
          timerEndsAt,
          remainingMsOnPause: null,
          updatedAt: new Date(),
        })
        .where(eq(auctionRooms.id, room.id));
    });

    await recordAuctionEvent({
      roomId: room.id,
      roomCode: code,
      eventType: 'PLAYER_PRESENTED',
      roundNumber: room.currentRound,
      lotNumber: nextLotNumber,
      playerId: playerRow.id,
      playerName: playerRow.name,
      amountLakhs: playerRow.basePriceLakhs,
      commentary: commentaryPlayerPresented({
        playerName: playerRow.name,
        nationality: playerRow.nationality,
        role: playerRow.role,
        basePriceLakhs: playerRow.basePriceLakhs,
        lotNumber: nextLotNumber,
        roundNumber: room.currentRound,
      }),
    });

    scheduleRoomTimer(code, timerEndsAt);
    await broadcastRoomSnapshot(code);

    const snapshot = await getRoomSnapshot(code);
    if (!snapshot) throw new Error('Room not found.');
    return snapshot;
  });
}

export async function placeHumanBid(params: {
  roomCode: string;
  bidderUid: string;
  expectedAmountLakhs?: number;
}): Promise<RoomSnapshot> {
  const code = params.roomCode.trim().toUpperCase();

  return withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) throw new Error('Room not found.');
    if (room.status !== 'LIVE') {
      throw new Error(
        room.status === 'PAUSED' ? 'Auction is currently paused.' : 'Auction is not live.',
      );
    }
    if (!room.currentPlayerId || !room.timerEndsAt) {
      throw new Error('No player is currently on the auction block.');
    }
    if (Date.now() >= room.timerEndsAt.getTime()) {
      throw new Error('Bidding time has expired for this player.');
    }

    const [playerRow] = await db
      .select()
      .from(players)
      .where(eq(players.id, room.currentPlayerId))
      .limit(1);
    if (!playerRow) throw new Error('Current player record missing.');

    const [participantRow] = await db
      .select()
      .from(roomParticipants)
      .where(and(eq(roomParticipants.roomId, room.id), eq(roomParticipants.userUid, params.bidderUid)))
      .limit(1);

    if (!participantRow || participantRow.isSpectator) {
      throw new Error('Spectators cannot place bids in the auction.');
    }
    if (!isValidTeamCode(participantRow.teamCode)) {
      throw new Error('You must own an IPL franchise in this room to bid.');
    }

    const boughtRows = await db
      .select({ isOverseas: players.isOverseas })
      .from(roomPlayerStates)
      .innerJoin(players, eq(roomPlayerStates.playerId, players.id))
      .where(
        and(
          eq(roomPlayerStates.roomId, room.id),
          eq(roomPlayerStates.status, 'SOLD'),
          eq(roomPlayerStates.soldToTeamCode, participantRow.teamCode),
        ),
      );

    const totalPlayers = boughtRows.length;
    const overseasCount = boughtRows.filter((r) => r.isOverseas).length;
    const indianCount = totalPlayers - overseasCount;

    const hasAnyBid = Boolean(room.currentHighestTeamCode && room.currentBidLakhs > 0);
    const nextBidLakhs = getNextBidLakhs(
      room.currentBidLakhs,
      hasAnyBid,
      playerRow.basePriceLakhs,
      room.incrementMode as IncrementMode,
      room.fixedIncrementLakhs,
    );

    if (
      typeof params.expectedAmountLakhs === 'number' &&
      params.expectedAmountLakhs !== nextBidLakhs
    ) {
      throw new Error(
        `Bid updated by another franchise! Required bid is now ₹${(nextBidLakhs / 100).toFixed(2)} Cr.`,
      );
    }

    const validation = validateParticipantBid({
      participant: {
        teamCode: participantRow.teamCode,
        remainingPurseLakhs: participantRow.remainingPurseLakhs,
        totalPlayers,
        overseasCount,
        indianCount,
        hasPassedCurrent: participantRow.hasPassedCurrent,
      },
      currentPlayer: { isOverseas: playerRow.isOverseas },
      nextBidLakhs,
      currentHighestTeamCode: room.currentHighestTeamCode,
      rules: {
        maxSquadSize: room.maxSquadSize,
        maxOverseas: room.maxOverseas,
        minIndian: room.minIndian,
      },
    });

    if (!validation.allowed) {
      throw new Error(validation.reason || 'Bid rejected by auction rules.');
    }

    const existingLotBids = await db
      .select({ teamCode: bids.teamCode })
      .from(bids)
      .where(
        and(
          eq(bids.roomId, room.id),
          eq(bids.playerId, playerRow.id),
          eq(bids.roundNumber, room.currentRound),
          eq(bids.isCorrected, false),
        ),
      );

    const isFirstBidByTeam = !existingLotBids.some((b) => b.teamCode === participantRow.teamCode);
    const distinctTeams = new Set([
      ...existingLotBids.map((b) => b.teamCode),
      participantRow.teamCode,
    ]);

    const newTimerEndsAt = new Date(Date.now() + room.countdownSeconds * 1000);

    await db.transaction(async (tx) => {
      await tx.insert(bids).values({
        roomId: room.id,
        playerId: playerRow.id,
        bidderUid: participantRow.userUid,
        bidderName: participantRow.displayName,
        teamCode: participantRow.teamCode!,
        amountLakhs: nextBidLakhs,
        roundNumber: room.currentRound,
        isCorrected: false,
      });

      await tx
        .update(auctionRooms)
        .set({
          currentBidLakhs: nextBidLakhs,
          currentHighestTeamCode: participantRow.teamCode,
          currentHighestBidderUid: participantRow.userUid,
          timerEndsAt: newTimerEndsAt,
          updatedAt: new Date(),
        })
        .where(eq(auctionRooms.id, room.id));
    });

    await recordAuctionEvent({
      roomId: room.id,
      roomCode: code,
      eventType: 'BID_PLACED',
      roundNumber: room.currentRound,
      lotNumber: room.currentLotNumber,
      playerId: playerRow.id,
      playerName: playerRow.name,
      teamCode: participantRow.teamCode,
      actorName: participantRow.displayName,
      amountLakhs: nextBidLakhs,
      commentary: commentaryBidPlaced({
        playerName: playerRow.name,
        teamCode: participantRow.teamCode,
        amountLakhs: nextBidLakhs,
        bidCountOnLot: existingLotBids.length + 1,
        distinctTeamsOnLot: distinctTeams.size,
        isFirstBidByTeam,
      }),
    });

    scheduleRoomTimer(code, newTimerEndsAt);
    await broadcastRoomSnapshot(code);

    const snapshot = await getRoomSnapshot(code);
    if (!snapshot) throw new Error('Room not found.');
    return snapshot;
  });
}

export async function passOnCurrentPlayer(roomCode: string, userUid: string): Promise<RoomSnapshot> {
  const code = roomCode.trim().toUpperCase();

  return withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) throw new Error('Room not found.');
    if (room.status !== 'LIVE' || !room.currentPlayerId) {
      throw new Error('No active player on the block.');
    }

    const [participant] = await db
      .select()
      .from(roomParticipants)
      .where(and(eq(roomParticipants.roomId, room.id), eq(roomParticipants.userUid, userUid)))
      .limit(1);

    if (!participant || participant.isSpectator || !isValidTeamCode(participant.teamCode)) {
      throw new Error('Only participating franchise owners can pass.');
    }
    if (room.currentHighestBidderUid === userUid) {
      throw new Error('You hold the highest bid and cannot pass.');
    }

    await db
      .update(roomParticipants)
      .set({ hasPassedCurrent: true })
      .where(eq(roomParticipants.id, participant.id));

    await broadcastRoomSnapshot(code);
    const snapshot = await getRoomSnapshot(code);
    if (!snapshot) throw new Error('Room not found.');
    return snapshot;
  });
}

async function finalizeCurrentLotInternal(
  roomCode: string,
  forcedByHost: boolean,
): Promise<RoomSnapshot | null> {
  const code = roomCode.trim().toUpperCase();

  return withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room || room.status !== 'LIVE' || !room.currentPlayerId) {
      return null;
    }

    if (!forcedByHost && room.timerEndsAt && Date.now() < room.timerEndsAt.getTime() - 100) {
      scheduleRoomTimer(code, room.timerEndsAt);
      return null;
    }

    clearRoomTimer(code);

    const [playerRow] = await db
      .select()
      .from(players)
      .where(eq(players.id, room.currentPlayerId))
      .limit(1);

    const [stateRow] = await db
      .select()
      .from(roomPlayerStates)
      .where(
        and(
          eq(roomPlayerStates.roomId, room.id),
          eq(roomPlayerStates.playerId, room.currentPlayerId),
        ),
      )
      .limit(1);

    if (!playerRow || !stateRow || stateRow.status !== 'ON_BLOCK') {
      return null;
    }

    let outcome: AuctionOutcomeBanner;

    if (room.currentHighestTeamCode && room.currentHighestBidderUid && room.currentBidLakhs > 0) {
      const winnerTeam = room.currentHighestTeamCode as TeamCode;
      const winningAmount = room.currentBidLakhs;

      await db.transaction(async (tx) => {
        const [winner] = await tx
          .select()
          .from(roomParticipants)
          .where(
            and(
              eq(roomParticipants.roomId, room.id),
              eq(roomParticipants.userUid, room.currentHighestBidderUid!),
            ),
          )
          .limit(1);

        if (!winner || winner.remainingPurseLakhs < winningAmount) {
          throw new Error('Winning franchise has insufficient purse to complete purchase.');
        }

        await tx
          .update(roomParticipants)
          .set({
            remainingPurseLakhs: winner.remainingPurseLakhs - winningAmount,
          })
          .where(eq(roomParticipants.id, winner.id));

        await tx
          .update(roomPlayerStates)
          .set({
            status: 'SOLD',
            soldToTeamCode: winnerTeam,
            soldToUid: winner.userUid,
            soldPriceLakhs: winningAmount,
            soldAt: new Date(),
          })
          .where(eq(roomPlayerStates.id, stateRow.id));

        await tx
          .update(roomParticipants)
          .set({ hasPassedCurrent: false })
          .where(eq(roomParticipants.roomId, room.id));

        await tx
          .update(auctionRooms)
          .set({
            currentPlayerId: null,
            currentBidLakhs: 0,
            currentHighestTeamCode: null,
            currentHighestBidderUid: null,
            timerEndsAt: null,
            remainingMsOnPause: null,
            updatedAt: new Date(),
          })
          .where(eq(auctionRooms.id, room.id));
      });

      outcome = {
        type: 'SOLD',
        playerName: playerRow.name,
        playerRole: playerRow.role as PlayerRole,
        nationality: playerRow.nationality,
        teamCode: winnerTeam,
        finalPriceLakhs: winningAmount,
        timestamp: Date.now(),
      };

      await recordAuctionEvent({
        roomId: room.id,
        roomCode: code,
        eventType: 'PLAYER_SOLD',
        roundNumber: room.currentRound,
        lotNumber: room.currentLotNumber,
        playerId: playerRow.id,
        playerName: playerRow.name,
        teamCode: winnerTeam,
        amountLakhs: winningAmount,
        commentary: commentaryPlayerSold({
          playerName: playerRow.name,
          teamCode: winnerTeam,
          finalPriceLakhs: winningAmount,
        }),
        mirrorToChat: true,
      });
    } else {
      await db.transaction(async (tx) => {
        await tx
          .update(roomPlayerStates)
          .set({
            status: 'UNSOLD',
            soldToTeamCode: null,
            soldToUid: null,
            soldPriceLakhs: null,
            soldAt: null,
          })
          .where(eq(roomPlayerStates.id, stateRow.id));

        await tx
          .update(roomParticipants)
          .set({ hasPassedCurrent: false })
          .where(eq(roomParticipants.roomId, room.id));

        await tx
          .update(auctionRooms)
          .set({
            currentPlayerId: null,
            currentBidLakhs: 0,
            currentHighestTeamCode: null,
            currentHighestBidderUid: null,
            timerEndsAt: null,
            remainingMsOnPause: null,
            updatedAt: new Date(),
          })
          .where(eq(auctionRooms.id, room.id));
      });

      outcome = {
        type: 'UNSOLD',
        playerName: playerRow.name,
        playerRole: playerRow.role as PlayerRole,
        nationality: playerRow.nationality,
        timestamp: Date.now(),
      };

      await recordAuctionEvent({
        roomId: room.id,
        roomCode: code,
        eventType: 'PLAYER_UNSOLD',
        roundNumber: room.currentRound,
        lotNumber: room.currentLotNumber,
        playerId: playerRow.id,
        playerName: playerRow.name,
        commentary: commentaryPlayerUnsold(playerRow.name, room.currentRound),
        mirrorToChat: true,
      });
    }

    roomLastOutcome.set(code, outcome);
    if (ioInstance) {
      ioInstance.to(`room:${code}`).emit('auction:outcome', outcome);
    }
    await broadcastRoomSnapshot(code);
    return getRoomSnapshot(code);
  });
}

export async function hostHammerCurrentLot(roomCode: string, hostUid: string): Promise<RoomSnapshot> {
  const code = roomCode.trim().toUpperCase();
  const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
  if (!room) throw new Error('Room not found.');
  if (room.hostUid !== hostUid) throw new Error('Only the room host can hammer the lot.');
  if (!room.currentPlayerId) throw new Error('No player is currently on the block.');

  const snap = await finalizeCurrentLotInternal(code, true);
  if (!snap) throw new Error('Unable to finalize current lot.');
  return snap;
}

export async function pauseAuction(roomCode: string, hostUid: string): Promise<RoomSnapshot> {
  const code = roomCode.trim().toUpperCase();

  return withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) throw new Error('Room not found.');
    if (room.hostUid !== hostUid) throw new Error('Only the host can pause the auction.');
    if (room.status !== 'LIVE') throw new Error('Auction is not currently live.');

    clearRoomTimer(code);
    const remainingMs = room.timerEndsAt
      ? Math.max(1000, room.timerEndsAt.getTime() - Date.now())
      : null;

    await db
      .update(auctionRooms)
      .set({
        status: 'PAUSED',
        timerEndsAt: null,
        remainingMsOnPause: remainingMs,
        updatedAt: new Date(),
      })
      .where(eq(auctionRooms.id, room.id));

    await recordAuctionEvent({
      roomId: room.id,
      roomCode: code,
      eventType: 'AUCTION_PAUSED',
      roundNumber: room.currentRound,
      lotNumber: room.currentLotNumber,
      commentary: commentaryAuctionPaused(),
    });

    await broadcastRoomSnapshot(code);
    const snapshot = await getRoomSnapshot(code);
    if (!snapshot) throw new Error('Room not found.');
    return snapshot;
  });
}

export async function resumeAuction(roomCode: string, hostUid: string): Promise<RoomSnapshot> {
  const code = roomCode.trim().toUpperCase();

  return withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) throw new Error('Room not found.');
    if (room.hostUid !== hostUid) throw new Error('Only the host can resume the auction.');
    if (room.status !== 'PAUSED') throw new Error('Auction is not paused.');

    let nextTimer: Date | null = null;
    if (room.currentPlayerId) {
      const ms =
        room.remainingMsOnPause && room.remainingMsOnPause > 1000
          ? room.remainingMsOnPause
          : room.countdownSeconds * 1000;
      nextTimer = new Date(Date.now() + ms);
    }

    await db
      .update(auctionRooms)
      .set({
        status: 'LIVE',
        timerEndsAt: nextTimer,
        remainingMsOnPause: null,
        updatedAt: new Date(),
      })
      .where(eq(auctionRooms.id, room.id));

    if (nextTimer) {
      scheduleRoomTimer(code, nextTimer);
    }

    await recordAuctionEvent({
      roomId: room.id,
      roomCode: code,
      eventType: 'AUCTION_RESUMED',
      roundNumber: room.currentRound,
      lotNumber: room.currentLotNumber,
      commentary: commentaryAuctionResumed(),
    });

    await broadcastRoomSnapshot(code);
    const snapshot = await getRoomSnapshot(code);
    if (!snapshot) throw new Error('Room not found.');
    return snapshot;
  });
}

export async function skipCurrentPlayer(roomCode: string, hostUid: string): Promise<RoomSnapshot> {
  const code = roomCode.trim().toUpperCase();

  return withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) throw new Error('Room not found.');
    if (room.hostUid !== hostUid) throw new Error('Only the host can skip a player.');
    if (!room.currentPlayerId) throw new Error('No player is currently on the block.');

    clearRoomTimer(code);

    const [playerRow] = await db
      .select({ name: players.name })
      .from(players)
      .where(eq(players.id, room.currentPlayerId))
      .limit(1);

    await db.transaction(async (tx) => {
      await tx
        .update(roomPlayerStates)
        .set({ status: 'SKIPPED' })
        .where(
          and(
            eq(roomPlayerStates.roomId, room.id),
            eq(roomPlayerStates.playerId, room.currentPlayerId!),
          ),
        );

      await tx
        .update(roomParticipants)
        .set({ hasPassedCurrent: false })
        .where(eq(roomParticipants.roomId, room.id));

      await tx
        .update(auctionRooms)
        .set({
          currentPlayerId: null,
          currentBidLakhs: 0,
          currentHighestTeamCode: null,
          currentHighestBidderUid: null,
          timerEndsAt: null,
          remainingMsOnPause: null,
          updatedAt: new Date(),
        })
        .where(eq(auctionRooms.id, room.id));
    });

    await recordAuctionEvent({
      roomId: room.id,
      roomCode: code,
      eventType: 'PLAYER_SKIPPED',
      roundNumber: room.currentRound,
      lotNumber: room.currentLotNumber,
      playerId: room.currentPlayerId,
      playerName: playerRow?.name ?? null,
      commentary: commentaryPlayerSkipped(playerRow?.name || 'Player'),
    });

    await broadcastRoomSnapshot(code);
    const snapshot = await getRoomSnapshot(code);
    if (!snapshot) throw new Error('Room not found.');
    return snapshot;
  });
}

export async function correctAccidentalBid(
  roomCode: string,
  hostUid: string,
): Promise<RoomSnapshot> {
  const code = roomCode.trim().toUpperCase();

  return withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) throw new Error('Room not found.');
    if (room.hostUid !== hostUid) throw new Error('Only the host can correct an accidental bid.');
    if (!room.currentPlayerId) throw new Error('No active player on the block to correct.');

    const activeBids = await db
      .select()
      .from(bids)
      .where(
        and(
          eq(bids.roomId, room.id),
          eq(bids.playerId, room.currentPlayerId),
          eq(bids.roundNumber, room.currentRound),
          eq(bids.isCorrected, false),
        ),
      )
      .orderBy(desc(bids.id));

    if (activeBids.length === 0) {
      throw new Error('There are no active bids on this player to correct.');
    }

    const [playerRow] = await db
      .select({ name: players.name })
      .from(players)
      .where(eq(players.id, room.currentPlayerId))
      .limit(1);

    const latestBid = activeBids[0];
    const previousBid = activeBids[1] ?? null;
    const newTimerEndsAt =
      room.status === 'LIVE' ? new Date(Date.now() + room.countdownSeconds * 1000) : null;

    await db.transaction(async (tx) => {
      await tx.update(bids).set({ isCorrected: true }).where(eq(bids.id, latestBid.id));

      await tx
        .update(auctionRooms)
        .set({
          currentBidLakhs: previousBid ? previousBid.amountLakhs : 0,
          currentHighestTeamCode: previousBid ? previousBid.teamCode : null,
          currentHighestBidderUid: previousBid ? previousBid.bidderUid : null,
          timerEndsAt: newTimerEndsAt,
          remainingMsOnPause: room.status === 'PAUSED' ? room.countdownSeconds * 1000 : null,
          updatedAt: new Date(),
        })
        .where(eq(auctionRooms.id, room.id));
    });

    if (newTimerEndsAt) {
      scheduleRoomTimer(code, newTimerEndsAt);
    }

    await recordAuctionEvent({
      roomId: room.id,
      roomCode: code,
      eventType: 'BID_CORRECTED',
      roundNumber: room.currentRound,
      lotNumber: room.currentLotNumber,
      playerId: room.currentPlayerId,
      playerName: playerRow?.name ?? null,
      amountLakhs: previousBid ? previousBid.amountLakhs : 0,
      commentary: commentaryBidCorrected(
        playerRow?.name || 'Player',
        previousBid ? previousBid.amountLakhs : 0,
      ),
    });

    await broadcastRoomSnapshot(code);
    const snapshot = await getRoomSnapshot(code);
    if (!snapshot) throw new Error('Room not found.');
    return snapshot;
  });
}

export async function undoLastCompletedSale(
  roomCode: string,
  hostUid: string,
): Promise<RoomSnapshot> {
  const code = roomCode.trim().toUpperCase();

  return withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) throw new Error('Room not found.');
    if (room.hostUid !== hostUid) throw new Error('Only the host can undo a completed sale.');
    if (room.status === 'COMPLETED')
      throw new Error('Cannot undo sales after the auction has ended.');

    const [lastSold] = await db
      .select()
      .from(roomPlayerStates)
      .where(and(eq(roomPlayerStates.roomId, room.id), eq(roomPlayerStates.status, 'SOLD')))
      .orderBy(desc(roomPlayerStates.soldAt), desc(roomPlayerStates.id))
      .limit(1);

    if (!lastSold || !lastSold.soldToUid || !lastSold.soldPriceLakhs) {
      throw new Error('There are no completed sales to undo.');
    }

    const [playerRow] = await db
      .select({ name: players.name })
      .from(players)
      .where(eq(players.id, lastSold.playerId))
      .limit(1);

    await db.transaction(async (tx) => {
      const [buyer] = await tx
        .select()
        .from(roomParticipants)
        .where(
          and(
            eq(roomParticipants.roomId, room.id),
            eq(roomParticipants.userUid, lastSold.soldToUid!),
          ),
        )
        .limit(1);

      if (buyer) {
        await tx
          .update(roomParticipants)
          .set({
            remainingPurseLakhs: buyer.remainingPurseLakhs + lastSold.soldPriceLakhs!,
          })
          .where(eq(roomParticipants.id, buyer.id));
      }

      await tx
        .update(roomPlayerStates)
        .set({
          status: 'PENDING',
          soldToTeamCode: null,
          soldToUid: null,
          soldPriceLakhs: null,
          soldAt: null,
        })
        .where(eq(roomPlayerStates.id, lastSold.id));
    });

    await recordAuctionEvent({
      roomId: room.id,
      roomCode: code,
      eventType: 'SALE_UNDONE',
      roundNumber: room.currentRound,
      lotNumber: room.currentLotNumber,
      playerId: lastSold.playerId,
      playerName: playerRow?.name ?? null,
      teamCode: isValidTeamCode(lastSold.soldToTeamCode) ? lastSold.soldToTeamCode : null,
      commentary: commentarySaleUndone(
        playerRow?.name || 'Player',
        isValidTeamCode(lastSold.soldToTeamCode) ? lastSold.soldToTeamCode : null,
      ),
      mirrorToChat: true,
    });

    roomLastOutcome.delete(code);
    await broadcastRoomSnapshot(code);
    const snapshot = await getRoomSnapshot(code);
    if (!snapshot) throw new Error('Room not found.');
    return snapshot;
  });
}

export async function reopenUnsoldPlayers(
  roomCode: string,
  hostUid: string,
  specificPlayerId?: number,
): Promise<RoomSnapshot> {
  const code = roomCode.trim().toUpperCase();

  return withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) throw new Error('Room not found.');
    if (room.hostUid !== hostUid) throw new Error('Only the host can reopen unsold players.');
    if (room.status === 'COMPLETED') throw new Error('Auction has already ended.');

    const nextRound = room.currentRound + 1;

    if (specificPlayerId) {
      const updated = await db
        .update(roomPlayerStates)
        .set({
          status: 'PENDING',
          roundNumber: nextRound,
        })
        .where(
          and(
            eq(roomPlayerStates.roomId, room.id),
            eq(roomPlayerStates.playerId, specificPlayerId),
            inArray(roomPlayerStates.status, ['UNSOLD', 'SKIPPED']),
          ),
        )
        .returning();

      if (updated.length === 0) {
        throw new Error('Player is not in the unsold or skipped list (already sold players cannot return).');
      }

      const [pRow] = await db
        .select({ name: players.name })
        .from(players)
        .where(eq(players.id, specificPlayerId))
        .limit(1);

      await db
        .update(auctionRooms)
        .set({ currentRound: nextRound, updatedAt: new Date() })
        .where(eq(auctionRooms.id, room.id));

      await recordAuctionEvent({
        roomId: room.id,
        roomCode: code,
        eventType: 'ROUND_REOPENED',
        roundNumber: nextRound,
        lotNumber: room.currentLotNumber,
        playerId: specificPlayerId,
        playerName: pRow?.name ?? null,
        commentary: commentaryRoundReopened(nextRound, 1, pRow?.name),
        mirrorToChat: true,
      });
    } else {
      const updated = await db
        .update(roomPlayerStates)
        .set({
          status: 'PENDING',
          roundNumber: nextRound,
        })
        .where(
          and(
            eq(roomPlayerStates.roomId, room.id),
            inArray(roomPlayerStates.status, ['UNSOLD', 'SKIPPED']),
          ),
        )
        .returning();

      if (updated.length === 0) {
        throw new Error('There are no unsold or skipped players to reopen.');
      }

      await db
        .update(auctionRooms)
        .set({ currentRound: nextRound, updatedAt: new Date() })
        .where(eq(auctionRooms.id, room.id));

      await recordAuctionEvent({
        roomId: room.id,
        roomCode: code,
        eventType: 'ROUND_REOPENED',
        roundNumber: nextRound,
        lotNumber: room.currentLotNumber,
        commentary: commentaryRoundReopened(nextRound, updated.length),
        mirrorToChat: true,
      });
    }

    await broadcastRoomSnapshot(code);
    const snapshot = await getRoomSnapshot(code);
    if (!snapshot) throw new Error('Room not found.');
    return snapshot;
  });
}

export async function endAuction(roomCode: string, hostUid: string): Promise<RoomSnapshot> {
  const code = roomCode.trim().toUpperCase();

  return withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) throw new Error('Room not found.');
    if (room.hostUid !== hostUid) throw new Error('Only the host can end the auction.');

    clearRoomTimer(code);
    const tradingEndsAt = new Date(Date.now() + (room.tradingDurationMinutes || 15) * 60_000);

    await db.transaction(async (tx) => {
      if (room.currentPlayerId) {
        await tx
          .update(roomPlayerStates)
          .set({ status: 'UNSOLD' })
          .where(
            and(
              eq(roomPlayerStates.roomId, room.id),
              eq(roomPlayerStates.playerId, room.currentPlayerId),
              eq(roomPlayerStates.status, 'ON_BLOCK'),
            ),
          );
      }

      await tx
        .update(auctionRooms)
        .set({
          status: 'TRADING',
          tradingEndsAt,
          currentPlayerId: null,
          currentBidLakhs: 0,
          currentHighestTeamCode: null,
          currentHighestBidderUid: null,
          timerEndsAt: null,
          remainingMsOnPause: null,
          updatedAt: new Date(),
        })
        .where(eq(auctionRooms.id, room.id));
    });

    const soldRows = await db
      .select({ id: roomPlayerStates.id })
      .from(roomPlayerStates)
      .where(and(eq(roomPlayerStates.roomId, room.id), eq(roomPlayerStates.status, 'SOLD')));

    await recordAuctionEvent({
      roomId: room.id,
      roomCode: code,
      eventType: 'TRADING_OPENED',
      roundNumber: room.currentRound,
      lotNumber: room.currentLotNumber,
      commentary: `THE AUCTION IS COMPLETE (${soldRows.length} players sold)! NOW ENTER THE PLAYER TRADING WINDOW.`,
      mirrorToChat: true,
    });

    emitRoomNotification(code, {
      kind: 'PHASE',
      title: 'THE AUCTION IS COMPLETE!',
      message: 'NOW ENTER THE PLAYER TRADING WINDOW. Propose swaps, cash deals, and multi-player trades.',
    });

    await broadcastRoomSnapshot(code);
    const snapshot = await getRoomSnapshot(code);
    if (!snapshot) throw new Error('Room not found.');
    return snapshot;
  });
}

export async function closeTradingWindow(roomCode: string, hostUid: string): Promise<RoomSnapshot> {
  const code = roomCode.trim().toUpperCase();

  return withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) throw new Error('Room not found.');
    if (room.hostUid !== hostUid) throw new Error('Only the host can close the trading window.');
    if (room.status !== 'TRADING') {
      throw new Error('The trading window is not currently open.');
    }

    await db.transaction(async (tx) => {
      // Cancel any open pending or host-approval trades immediately
      await tx
        .update(roomTrades)
        .set({ status: 'CANCELLED', updatedAt: new Date() })
        .where(
          and(
            eq(roomTrades.roomId, room.id),
            inArray(roomTrades.status, ['PENDING', 'AWAITING_HOST']),
          ),
        );

      await tx
        .update(auctionRooms)
        .set({
          status: 'SQUAD_SELECTION',
          tradingEndsAt: null,
          updatedAt: new Date(),
        })
        .where(eq(auctionRooms.id, room.id));
    });

    await recordAuctionEvent({
      roomId: room.id,
      roomCode: code,
      eventType: 'SQUAD_SELECTION_OPENED',
      roundNumber: room.currentRound,
      lotNumber: room.currentLotNumber,
      commentary:
        'PLAYER TRADING WINDOW CLOSED! Franchises now enter Final Squad Management & Playing XI Selection.',
      mirrorToChat: true,
    });

    emitRoomNotification(code, {
      kind: 'PHASE',
      title: 'TRADING WINDOW CLOSED',
      message: 'Now select your Playing XI, Captain, Vice-Captain, Wicketkeeper, and Impact Player.',
    });

    await broadcastRoomSnapshot(code);
    const snapshot = await getRoomSnapshot(code);
    if (!snapshot) throw new Error('Room not found.');
    return snapshot;
  });
}

export async function reopenTradingWindow(roomCode: string, hostUid: string): Promise<RoomSnapshot> {
  const code = roomCode.trim().toUpperCase();

  return withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) throw new Error('Room not found.');
    if (room.hostUid !== hostUid) throw new Error('Only the host can reopen the trading window.');
    if (room.status !== 'SQUAD_SELECTION' && room.status !== 'COMPLETED') {
      throw new Error('Trading window can only be reopened from Squad Selection or Completed phase.');
    }

    const tradingEndsAt = new Date(Date.now() + (room.tradingDurationMinutes || 15) * 60_000);
    await db
      .update(auctionRooms)
      .set({
        status: 'TRADING',
        tradingEndsAt,
        updatedAt: new Date(),
      })
      .where(eq(auctionRooms.id, room.id));

    await recordAuctionEvent({
      roomId: room.id,
      roomCode: code,
      eventType: 'TRADING_OPENED',
      roundNumber: room.currentRound,
      lotNumber: room.currentLotNumber,
      commentary: 'Host reopened the Player Trading Window for additional franchise negotiations.',
      mirrorToChat: true,
    });

    emitRoomNotification(code, {
      kind: 'PHASE',
      title: 'TRADING WINDOW REOPENED',
      message: 'Franchises can negotiate additional trades before final Playing XI lock-in.',
    });

    await broadcastRoomSnapshot(code);
    const snapshot = await getRoomSnapshot(code);
    if (!snapshot) throw new Error('Room not found.');
    return snapshot;
  });
}

export async function finalizeChampionship(
  roomCode: string,
  hostUid: string,
): Promise<RoomSnapshot> {
  const code = roomCode.trim().toUpperCase();

  return withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) throw new Error('Room not found.');
    if (room.hostUid !== hostUid) {
      throw new Error('Only the host can finalize championship comparison.');
    }

    await db.transaction(async (tx) => {
      await tx
        .update(roomTrades)
        .set({ status: 'CANCELLED', updatedAt: new Date() })
        .where(
          and(
            eq(roomTrades.roomId, room.id),
            inArray(roomTrades.status, ['PENDING', 'AWAITING_HOST']),
          ),
        );

      await tx
        .update(auctionRooms)
        .set({
          status: 'COMPLETED',
          tradingEndsAt: null,
          updatedAt: new Date(),
        })
        .where(eq(auctionRooms.id, room.id));
    });

    const soldRows = await db
      .select({ id: roomPlayerStates.id })
      .from(roomPlayerStates)
      .where(and(eq(roomPlayerStates.roomId, room.id), eq(roomPlayerStates.status, 'SOLD')));

    await recordAuctionEvent({
      roomId: room.id,
      roomCode: code,
      eventType: 'AUCTION_ENDED',
      roundNumber: room.currentRound,
      lotNumber: room.currentLotNumber,
      commentary: `${commentaryAuctionEnded(soldRows.length)} Final Franchise Comparison & Team Reports are now live!`,
      mirrorToChat: true,
    });

    emitRoomNotification(code, {
      kind: 'PHASE',
      title: 'CHAMPIONSHIP COMPARISON LIVE!',
      message: 'Explore Final Team Reports, Playing XI formations, and rule-based Franchise Awards.',
    });

    await broadcastRoomSnapshot(code);
    const snapshot = await getRoomSnapshot(code);
    if (!snapshot) throw new Error('Room not found.');
    return snapshot;
  });
}

// ============================================================================
// LIVE ROOM CHAT + HOST MODERATION
// ============================================================================

export async function postRoomChatMessage(params: {
  roomCode: string;
  userUid: string;
  message: string;
}): Promise<ChatMessageEntry> {
  const code = params.roomCode.trim().toUpperCase();
  const cleanMessage = params.message.trim().slice(0, 400);
  if (!cleanMessage) {
    throw new Error('Message cannot be empty.');
  }

  const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
  if (!room) throw new Error('Auction room not found.');

  const [participant] = await db
    .select()
    .from(roomParticipants)
    .where(and(eq(roomParticipants.roomId, room.id), eq(roomParticipants.userUid, params.userUid)))
    .limit(1);

  if (!participant) {
    throw new Error('Join the room as a franchise owner or spectator to chat.');
  }
  if (participant.isChatMuted) {
    throw new Error('You have been muted in room chat by the host.');
  }

  const [inserted] = await db
    .insert(roomChatMessages)
    .values({
      roomId: room.id,
      senderUid: participant.userUid,
      senderName: participant.displayName,
      teamCode: participant.teamCode,
      isSpectator: participant.isSpectator,
      isSystem: false,
      message: cleanMessage,
      isDeleted: false,
    })
    .returning();

  const entry: ChatMessageEntry = {
    id: inserted.id,
    senderUid: inserted.senderUid,
    senderName: inserted.senderName,
    teamCode: isValidTeamCode(inserted.teamCode) ? inserted.teamCode : null,
    isSpectator: inserted.isSpectator,
    isSystem: false,
    message: inserted.message,
    isDeleted: false,
    createdAt: inserted.createdAt.toISOString(),
  };

  if (ioInstance) {
    ioInstance.to(`room:${code}`).emit('chat:message', entry);
  }
  return entry;
}

export async function hostDeleteChatMessage(params: {
  roomCode: string;
  hostUid: string;
  messageId: number;
}): Promise<RoomSnapshot> {
  const code = params.roomCode.trim().toUpperCase();
  const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
  if (!room) throw new Error('Room not found.');
  if (room.hostUid !== params.hostUid) throw new Error('Only the room host can moderate chat.');

  await db
    .update(roomChatMessages)
    .set({ isDeleted: true, message: '[Message removed by host]' })
    .where(and(eq(roomChatMessages.id, params.messageId), eq(roomChatMessages.roomId, room.id)));

  await broadcastRoomSnapshot(code);
  const snap = await getRoomSnapshot(code);
  if (!snap) throw new Error('Room not found.');
  return snap;
}

export async function hostToggleChatMute(params: {
  roomCode: string;
  hostUid: string;
  targetUserUid: string;
  muted: boolean;
}): Promise<RoomSnapshot> {
  const code = params.roomCode.trim().toUpperCase();
  const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
  if (!room) throw new Error('Room not found.');
  if (room.hostUid !== params.hostUid) throw new Error('Only the room host can mute participants.');
  if (params.targetUserUid === room.hostUid) throw new Error('The host cannot be muted.');

  await db
    .update(roomParticipants)
    .set({ isChatMuted: params.muted })
    .where(
      and(
        eq(roomParticipants.roomId, room.id),
        eq(roomParticipants.userUid, params.targetUserUid),
      ),
    );

  await broadcastRoomSnapshot(code);
  const snap = await getRoomSnapshot(code);
  if (!snap) throw new Error('Room not found.');
  return snap;
}

// ============================================================================
// CHRONOLOGICAL EVENT REPLAY
// ============================================================================

export async function getRoomReplayEvents(roomCode: string): Promise<AuctionEventEntry[]> {
  const code = roomCode.trim().toUpperCase();
  try {
    const [room] = await db.select({ id: auctionRooms.id }).from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) throw new Error('Room not found.');

    const rows = await db
      .select()
      .from(auctionEvents)
      .where(eq(auctionEvents.roomId, room.id))
      .orderBy(asc(auctionEvents.id));

    return rows.map((e) => ({
      id: e.id,
      eventType: e.eventType as AuctionEventType,
      roundNumber: e.roundNumber,
      lotNumber: e.lotNumber,
      playerId: e.playerId,
      playerName: e.playerName,
      teamCode: isValidTeamCode(e.teamCode) ? e.teamCode : null,
      actorName: e.actorName,
      amountLakhs: e.amountLakhs,
      commentary: e.commentary,
      createdAt: e.createdAt.toISOString(),
    }));
  } catch (error) {
    console.error(`Database error in getRoomReplayEvents(${code}):`, error);
    throw new Error('Failed to load auction replay history.', { cause: error });
  }
}

// ============================================================================
// FULL SYNCHRONIZED ROOM SNAPSHOT
// ============================================================================

export async function getRoomSnapshot(roomCode: string): Promise<RoomSnapshot | null> {
  const code = roomCode.trim().toUpperCase();
  try {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) return null;

    if (room.status === 'LIVE' && room.currentPlayerId && room.timerEndsAt && !roomTimers.has(code)) {
      scheduleRoomTimer(code, room.timerEndsAt);
    }

    const [
      participantRows,
      playerStateRows,
      recentBidRows,
      commentaryRows,
      chatRows,
      settingsHistoryRows,
      tradeRows,
      playingXiRows,
    ] = await Promise.all([
      db
        .select()
        .from(roomParticipants)
        .where(eq(roomParticipants.roomId, room.id))
        .orderBy(asc(roomParticipants.joinedAt)),
      db
        .select({
          state: roomPlayerStates,
          player: players,
        })
        .from(roomPlayerStates)
        .innerJoin(players, eq(roomPlayerStates.playerId, players.id))
        .where(eq(roomPlayerStates.roomId, room.id))
        .orderBy(asc(roomPlayerStates.lotOrder), asc(roomPlayerStates.id)),
      db
        .select({
          bid: bids,
          playerName: players.name,
        })
        .from(bids)
        .innerJoin(players, eq(bids.playerId, players.id))
        .where(eq(bids.roomId, room.id))
        .orderBy(desc(bids.id))
        .limit(80),
      db
        .select()
        .from(auctionEvents)
        .where(eq(auctionEvents.roomId, room.id))
        .orderBy(desc(auctionEvents.id))
        .limit(50),
      db
        .select()
        .from(roomChatMessages)
        .where(eq(roomChatMessages.roomId, room.id))
        .orderBy(desc(roomChatMessages.id))
        .limit(100),
      db
        .select()
        .from(roomSettingsHistory)
        .where(eq(roomSettingsHistory.roomId, room.id))
        .orderBy(desc(roomSettingsHistory.id))
        .limit(50),
      db
        .select()
        .from(roomTrades)
        .where(eq(roomTrades.roomId, room.id))
        .orderBy(desc(roomTrades.id))
        .limit(100),
      db
        .select()
        .from(franchisePlayingXis)
        .where(eq(franchisePlayingXis.roomId, room.id))
        .orderBy(asc(franchisePlayingXis.teamCode)),
    ]);

    const squadByTeam = new Map<string, SquadPlayer[]>();
    const poolPlayerMap = new Map<
      number,
      {
        playerId: number;
        name: string;
        role: PlayerRole;
        nationality: string;
        isOverseas: boolean;
        soldPriceLakhs: number;
      }
    >();
    let currentPlayerRecord = null;
    const poolStats = { total: playerStateRows.length, pending: 0, sold: 0, unsold: 0, skipped: 0 };

    const playerPool: RoomPlayerItem[] = playerStateRows.map(({ state, player }) => {
      const mappedPlayer = mapPlayerRow(player);
      const status = state.status as RoomPlayerStatus;

      poolPlayerMap.set(player.id, {
        playerId: player.id,
        name: player.name,
        role: mappedPlayer.role,
        nationality: player.nationality,
        isOverseas: player.isOverseas,
        soldPriceLakhs: state.soldPriceLakhs ?? player.basePriceLakhs,
      });

      if (status === 'PENDING') poolStats.pending++;
      else if (status === 'SOLD') poolStats.sold++;
      else if (status === 'UNSOLD') poolStats.unsold++;
      else if (status === 'SKIPPED') poolStats.skipped++;

      if (room.currentPlayerId && player.id === room.currentPlayerId) {
        currentPlayerRecord = mappedPlayer;
      }

      if (status === 'SOLD' && state.soldToTeamCode && state.soldPriceLakhs !== null) {
        const list = squadByTeam.get(state.soldToTeamCode) ?? [];
        list.push({
          playerId: player.id,
          name: player.name,
          nationality: player.nationality,
          isOverseas: player.isOverseas,
          role: mappedPlayer.role,
          detailedCategory: mappedPlayer.detailedCategory,
          sourceType: mappedPlayer.sourceType,
          cappedStatus: mappedPlayer.cappedStatus,
          battingStyle: player.battingStyle,
          bowlingStyle: player.bowlingStyle,
          basePriceLakhs: player.basePriceLakhs,
          soldPriceLakhs: state.soldPriceLakhs,
          auctionSet: player.auctionSet,
          soldAt: state.soldAt ? state.soldAt.toISOString() : null,
        });
        squadByTeam.set(state.soldToTeamCode, list);
      }

      return {
        stateId: state.id,
        player: mappedPlayer,
        status,
        soldToTeamCode: isValidTeamCode(state.soldToTeamCode) ? state.soldToTeamCode : null,
        soldPriceLakhs: state.soldPriceLakhs,
        lotOrder: state.lotOrder,
        roundNumber: state.roundNumber,
        soldAt: state.soldAt ? state.soldAt.toISOString() : null,
      };
    });

    const ownerNameByTeam = new Map<string, string>();
    const mappedAll: ParticipantState[] = participantRows.map((p) => {
      const teamCode = isValidTeamCode(p.teamCode) ? p.teamCode : null;
      if (teamCode) ownerNameByTeam.set(teamCode, p.displayName);
      const squad = teamCode ? squadByTeam.get(teamCode) ?? [] : [];
      const roleCounts: Record<PlayerRole, number> = {
        Batsman: 0,
        Bowler: 0,
        'All-Rounder': 0,
        Wicketkeeper: 0,
      };
      let overseasCount = 0;
      for (const sp of squad) {
        roleCounts[sp.role] = (roleCounts[sp.role] ?? 0) + 1;
        if (sp.isOverseas) overseasCount++;
      }

      const tradeCashNetLakhs = p.tradeCashNetLakhs ?? 0;
      const spentPurseLakhs = Math.max(0, room.startingPurseLakhs - p.remainingPurseLakhs);
      const auctionSpentLakhs = Math.max(
        0,
        room.startingPurseLakhs - p.remainingPurseLakhs + tradeCashNetLakhs,
      );

      return {
        id: p.id,
        userUid: p.userUid,
        displayName: p.displayName,
        teamCode,
        isReady: p.isReady,
        isHost: p.isHost,
        isSpectator: p.isSpectator,
        isChatMuted: p.isChatMuted,
        isOnline: isUserOnlineInRoom(code, p.userUid),
        remainingPurseLakhs: p.remainingPurseLakhs,
        spentPurseLakhs,
        auctionSpentLakhs,
        tradeCashNetLakhs,
        hasPassedCurrent: p.hasPassedCurrent,
        squad,
        totalPlayers: squad.length,
        overseasCount,
        indianCount: squad.length - overseasCount,
        roleCounts,
      };
    });

    const participants = mappedAll.filter((p) => !p.isSpectator);
    const spectators = mappedAll.filter((p) => p.isSpectator);

    const recentActivity: BidEntry[] = recentBidRows.map(({ bid, playerName }) => ({
      id: bid.id,
      playerId: bid.playerId,
      playerName,
      bidderUid: bid.bidderUid,
      bidderName: bid.bidderName,
      teamCode: bid.teamCode as TeamCode,
      amountLakhs: bid.amountLakhs,
      roundNumber: bid.roundNumber,
      isCorrected: bid.isCorrected,
      createdAt: bid.createdAt.toISOString(),
    }));

    const currentPlayerBids = room.currentPlayerId
      ? recentActivity.filter(
          (b) => b.playerId === room.currentPlayerId && b.roundNumber === room.currentRound,
        )
      : [];

    const commentaryFeed: AuctionEventEntry[] = commentaryRows.map((e) => ({
      id: e.id,
      eventType: e.eventType as AuctionEventType,
      roundNumber: e.roundNumber,
      lotNumber: e.lotNumber,
      playerId: e.playerId,
      playerName: e.playerName,
      teamCode: isValidTeamCode(e.teamCode) ? e.teamCode : null,
      actorName: e.actorName,
      amountLakhs: e.amountLakhs,
      commentary: e.commentary,
      createdAt: e.createdAt.toISOString(),
    }));

    const chatMessages: ChatMessageEntry[] = [...chatRows].reverse().map((m) => ({
      id: m.id,
      senderUid: m.senderUid,
      senderName: m.senderName,
      teamCode: isValidTeamCode(m.teamCode) ? m.teamCode : null,
      isSpectator: m.isSpectator,
      isSystem: m.isSystem,
      message: m.message,
      isDeleted: m.isDeleted,
      createdAt: m.createdAt.toISOString(),
    }));

    const settingsHistory: SettingsChangeEntry[] = settingsHistoryRows.map((h) => ({
      id: h.id,
      changedByUid: h.changedByUid,
      changedByName: h.changedByName,
      summary: h.summary,
      changesJson: h.changesJson || {},
      warningAcknowledged: h.warningAcknowledged,
      createdAt: h.createdAt.toISOString(),
    }));

    const trades: TradeProposalEntry[] = tradeRows.map((t) => {
      const offeredIds = Array.isArray(t.offeredPlayerIds) ? t.offeredPlayerIds : [];
      const requestedIds = Array.isArray(t.requestedPlayerIds) ? t.requestedPlayerIds : [];
      return {
        id: t.id,
        tradeType: t.tradeType as TradeType,
        fromTeamCode: t.fromTeamCode as TeamCode,
        fromUid: t.fromUid,
        fromOwnerName: ownerNameByTeam.get(t.fromTeamCode) || 'Franchise Owner',
        toTeamCode: t.toTeamCode as TeamCode,
        toUid: t.toUid,
        toOwnerName: ownerNameByTeam.get(t.toTeamCode) || 'Franchise Owner',
        offeredPlayerIds: offeredIds,
        requestedPlayerIds: requestedIds,
        offeredPlayers: offeredIds
          .map((pid) => poolPlayerMap.get(pid))
          .filter((x): x is NonNullable<typeof x> => Boolean(x)),
        requestedPlayers: requestedIds
          .map((pid) => poolPlayerMap.get(pid))
          .filter((x): x is NonNullable<typeof x> => Boolean(x)),
        cashFromProposerLakhs: t.cashFromProposerLakhs,
        cashFromReceiverLakhs: t.cashFromReceiverLakhs,
        message: t.message,
        status: t.status as TradeStatus,
        parentTradeId: t.parentTradeId,
        executedAt: t.executedAt ? t.executedAt.toISOString() : null,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      };
    });

    const playingXis: PlayingXiConfig[] = playingXiRows.map((x) => ({
      id: x.id,
      teamCode: x.teamCode as TeamCode,
      ownerUid: x.ownerUid,
      playingXiPlayerIds: Array.isArray(x.playingXiPlayerIds) ? x.playingXiPlayerIds : [],
      battingOrderRoles: x.battingOrderRoles || {},
      substitutePlayerIds: Array.isArray(x.substitutePlayerIds) ? x.substitutePlayerIds : [],
      captainPlayerId: x.captainPlayerId,
      viceCaptainPlayerId: x.viceCaptainPlayerId,
      wicketkeeperPlayerId: x.wicketkeeperPlayerId,
      impactPlayerId: x.impactPlayerId,
      formationLayout: (x.formationLayout as FormationLayoutId) || 'CLASSIC_T20',
      isConfirmed: x.isConfirmed,
      confirmedAt: x.confirmedAt ? x.confirmedAt.toISOString() : null,
      updatedAt: x.updatedAt.toISOString(),
    }));

    const hasAnyBid = Boolean(room.currentHighestTeamCode && room.currentBidLakhs > 0);
    const nextBidLakhs = currentPlayerRecord
      ? getNextBidLakhs(
          room.currentBidLakhs,
          hasAnyBid,
          (currentPlayerRecord as { basePriceLakhs: number }).basePriceLakhs,
          room.incrementMode as IncrementMode,
          room.fixedIncrementLakhs,
        )
      : null;

    return {
      id: room.id,
      code: room.code,
      name: room.name,
      hostUid: room.hostUid,
      status: room.status as RoomStatus,
      rules: {
        startingPurseLakhs: room.startingPurseLakhs,
        maxSquadSize: room.maxSquadSize,
        minSquadSize: room.minSquadSize,
        maxOverseas: room.maxOverseas,
        minIndian: room.minIndian,
        countdownSeconds: room.countdownSeconds,
        incrementMode: room.incrementMode as IncrementMode,
        fixedIncrementLakhs: room.fixedIncrementLakhs,
        minBasePriceLakhs: room.minBasePriceLakhs,
        selectionOrderMode: (room.selectionOrderMode as SelectionOrderMode) || 'SET_PRIORITY',
        enabledRoles: (room.enabledRoles as PlayerRole[]) || [
          'Batsman',
          'Bowler',
          'All-Rounder',
          'Wicketkeeper',
        ],
        enabledCategories: (room.enabledCategories as DetailedPlayerCategory[]) || [
          ...ALL_DETAILED_CATEGORIES,
        ],
        teamAssignmentMode: room.teamAssignmentMode as TeamAssignmentMode,
        tradingDurationMinutes: room.tradingDurationMinutes,
        maxTradesPerTeam: room.maxTradesPerTeam,
        allowCashTrades: room.allowCashTrades,
        allowMultiPlayerTrades: room.allowMultiPlayerTrades,
        requireHostTradeApproval: room.requireHostTradeApproval,
      },
      currentPlayer: currentPlayerRecord,
      currentLotNumber: room.currentLotNumber,
      currentRound: room.currentRound,
      currentBidLakhs: room.currentBidLakhs,
      currentHighestTeamCode: isValidTeamCode(room.currentHighestTeamCode)
        ? room.currentHighestTeamCode
        : null,
      currentHighestBidderUid: room.currentHighestBidderUid,
      nextBidLakhs,
      timerEndsAt: room.timerEndsAt ? room.timerEndsAt.toISOString() : null,
      tradingEndsAt: room.tradingEndsAt ? room.tradingEndsAt.toISOString() : null,
      remainingMsOnPause: room.remainingMsOnPause,
      serverTime: new Date().toISOString(),
      participants,
      spectators,
      currentPlayerBids,
      recentActivity,
      commentaryFeed,
      chatMessages,
      settingsHistory,
      trades,
      playingXis,
      poolStats,
      playerPool,
      lastOutcome: roomLastOutcome.get(code) ?? null,
      createdAt: room.createdAt.toISOString(),
    };
  } catch (error) {
    console.error(`Database error in getRoomSnapshot(${code}):`, error);
    throw new Error('Failed to load auction room state.', { cause: error });
  }
}
