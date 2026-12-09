import { and, eq, inArray, or } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  auctionRooms,
  franchisePlayingXis,
  players,
  roomParticipants,
  roomPlayerStates,
  roomTrades,
} from '../db/schema.ts';
import { isValidTeamCode, type TeamCode } from '../shared/franchises.ts';
import { validatePlayingXi, type PlayingXiInput } from '../shared/playingXiRules.ts';
import type {
  DetailedPlayerCategory,
  FormationLayoutId,
  PlayerRole,
  PlayerSourceType,
  RoomSnapshot,
  SquadPlayer,
  TradeType,
} from '../shared/types.ts';
import {
  broadcastRoomSnapshot,
  emitRoomNotification,
  getRoomSnapshot,
  recordAuctionEvent,
  withRoomLock,
} from './auctionService.ts';

const VALID_TRADE_TYPES = new Set<TradeType>([
  'PLAYER_FOR_PLAYER',
  'PLAYER_PLUS_CASH',
  'MULTI_PLAYER',
  'PLAYER_PURCHASE',
  'CUSTOM',
]);

const VALID_FORMATIONS = new Set<FormationLayoutId>([
  'CLASSIC_T20',
  'ATTACKING_FIELD',
  'BALANCED_XI',
]);

function normalizeIdArray(input: unknown): number[] {
  if (!Array.isArray(input)) return [];
  const nums = input
    .map((v) => Math.round(Number(v)))
    .filter((n) => Number.isInteger(n) && n > 0);
  return Array.from(new Set(nums));
}

function fmtLakhs(lakhs: number): string {
  if (lakhs >= 100) return `₹${(lakhs / 100).toFixed(2)} Cr`;
  return `₹${lakhs} L`;
}

export interface TradeTermsInput {
  toTeamCode: TeamCode;
  tradeType?: TradeType;
  offeredPlayerIds: number[];
  requestedPlayerIds: number[];
  cashFromProposerLakhs?: number;
  cashFromReceiverLakhs?: number;
  message?: string;
}

/**
 * Pure server-side validation helper reused for both proposing and executing trades
 * so rules are enforced atomically at both creation and final acceptance time.
 */
async function validateTradeState(params: {
  room: typeof auctionRooms.$inferSelect;
  fromTeamCode: TeamCode;
  toTeamCode: TeamCode;
  offeredPlayerIds: number[];
  requestedPlayerIds: number[];
  cashFromProposerLakhs: number;
  cashFromReceiverLakhs: number;
}) {
  const {
    room,
    fromTeamCode,
    toTeamCode,
    offeredPlayerIds,
    requestedPlayerIds,
    cashFromProposerLakhs,
    cashFromReceiverLakhs,
  } = params;

  if (fromTeamCode === toTeamCode) {
    throw new Error('Cannot propose a trade with your own franchise.');
  }

  if (
    offeredPlayerIds.length === 0 &&
    requestedPlayerIds.length === 0
  ) {
    throw new Error('A trade must include at least one player being exchanged or purchased.');
  }

  if (cashFromProposerLakhs < 0 || cashFromReceiverLakhs < 0) {
    throw new Error('Cash amounts must be zero or positive.');
  }

  if (cashFromProposerLakhs > 0 && cashFromReceiverLakhs > 0) {
    throw new Error('Specify a net cash adjustment in one direction only.');
  }

  if (
    (cashFromProposerLakhs > 0 || cashFromReceiverLakhs > 0) &&
    !room.allowCashTrades
  ) {
    throw new Error('Cash adjustments are disabled by the host for this trading window.');
  }

  if (
    (offeredPlayerIds.length > 1 || requestedPlayerIds.length > 1) &&
    !room.allowMultiPlayerTrades
  ) {
    throw new Error('Multi-player package trades are disabled by the host.');
  }

  // Must offer something meaningful in return
  if (offeredPlayerIds.length === 0 && cashFromProposerLakhs === 0) {
    throw new Error('Offer at least one player or a cash fee for the requested player(s).');
  }
  if (requestedPlayerIds.length === 0 && cashFromReceiverLakhs === 0) {
    throw new Error('Request at least one player or a cash fee in return.');
  }

  // Verify both franchises exist and are human-owned
  const participants = await db
    .select()
    .from(roomParticipants)
    .where(
      and(
        eq(roomParticipants.roomId, room.id),
        eq(roomParticipants.isSpectator, false),
        inArray(roomParticipants.teamCode, [fromTeamCode, toTeamCode]),
      ),
    );

  const fromTeam = participants.find((p) => p.teamCode === fromTeamCode);
  const toTeam = participants.find((p) => p.teamCode === toTeamCode);

  if (!fromTeam || !toTeam) {
    throw new Error('Both franchises must be active human participants in this room.');
  }

  // Check max completed trades per franchise
  const completedTrades = await db
    .select({ fromTeamCode: roomTrades.fromTeamCode, toTeamCode: roomTrades.toTeamCode })
    .from(roomTrades)
    .where(and(eq(roomTrades.roomId, room.id), eq(roomTrades.status, 'ACCEPTED')));

  const fromCompletedCount = completedTrades.filter(
    (t) => t.fromTeamCode === fromTeamCode || t.toTeamCode === fromTeamCode,
  ).length;
  const toCompletedCount = completedTrades.filter(
    (t) => t.fromTeamCode === toTeamCode || t.toTeamCode === toTeamCode,
  ).length;

  if (fromCompletedCount >= room.maxTradesPerTeam) {
    throw new Error(
      `${fromTeamCode} has reached the maximum limit of ${room.maxTradesPerTeam} completed trades.`,
    );
  }
  if (toCompletedCount >= room.maxTradesPerTeam) {
    throw new Error(
      `${toTeamCode} has reached the maximum limit of ${room.maxTradesPerTeam} completed trades.`,
    );
  }

  // Verify purses cover cash obligations
  if (cashFromProposerLakhs > fromTeam.remainingPurseLakhs) {
    throw new Error(
      `${fromTeamCode} does not have enough purse (${fmtLakhs(fromTeam.remainingPurseLakhs)}) to pay ${fmtLakhs(cashFromProposerLakhs)}.`,
    );
  }
  if (cashFromReceiverLakhs > toTeam.remainingPurseLakhs) {
    throw new Error(
      `${toTeamCode} does not have enough purse (${fmtLakhs(toTeam.remainingPurseLakhs)}) to pay ${fmtLakhs(cashFromReceiverLakhs)}.`,
    );
  }

  // Load current SOLD squads for both teams
  const soldRows = await db
    .select({ state: roomPlayerStates, player: players })
    .from(roomPlayerStates)
    .innerJoin(players, eq(roomPlayerStates.playerId, players.id))
    .where(
      and(
        eq(roomPlayerStates.roomId, room.id),
        eq(roomPlayerStates.status, 'SOLD'),
        inArray(roomPlayerStates.soldToTeamCode, [fromTeamCode, toTeamCode]),
      ),
    );

  const fromOwnedMap = new Map<number, typeof players.$inferSelect>();
  const toOwnedMap = new Map<number, typeof players.$inferSelect>();

  for (const row of soldRows) {
    if (row.state.soldToTeamCode === fromTeamCode) {
      fromOwnedMap.set(row.player.id, row.player);
    } else if (row.state.soldToTeamCode === toTeamCode) {
      toOwnedMap.set(row.player.id, row.player);
    }
  }

  // Verify ownership of every offered & requested player
  for (const pid of offeredPlayerIds) {
    if (!fromOwnedMap.has(pid)) {
      throw new Error(`${fromTeamCode} does not currently own one of the offered players.`);
    }
  }
  for (const pid of requestedPlayerIds) {
    if (!toOwnedMap.has(pid)) {
      throw new Error(`${toTeamCode} does not currently own one of the requested players.`);
    }
  }

  // Check post-trade squad size and overseas caps for BOTH franchises
  const fromOverseasNow = Array.from(fromOwnedMap.values()).filter((p) => p.isOverseas).length;
  const toOverseasNow = Array.from(toOwnedMap.values()).filter((p) => p.isOverseas).length;

  const offeredOverseas = offeredPlayerIds.filter((id) => fromOwnedMap.get(id)?.isOverseas).length;
  const requestedOverseas = requestedPlayerIds.filter((id) => toOwnedMap.get(id)?.isOverseas).length;

  const fromSquadAfter = fromOwnedMap.size - offeredPlayerIds.length + requestedPlayerIds.length;
  const toSquadAfter = toOwnedMap.size - requestedPlayerIds.length + offeredPlayerIds.length;

  const fromOverseasAfter = fromOverseasNow - offeredOverseas + requestedOverseas;
  const toOverseasAfter = toOverseasNow - requestedOverseas + offeredOverseas;

  if (fromSquadAfter > room.maxSquadSize) {
    throw new Error(
      `Trade would put ${fromTeamCode} over the Max Squad Size of ${room.maxSquadSize} players.`,
    );
  }
  if (toSquadAfter > room.maxSquadSize) {
    throw new Error(
      `Trade would put ${toTeamCode} over the Max Squad Size of ${room.maxSquadSize} players.`,
    );
  }
  if (fromOverseasAfter > room.maxOverseas) {
    throw new Error(
      `Trade would put ${fromTeamCode} over the Max Overseas limit of ${room.maxOverseas}.`,
    );
  }
  if (toOverseasAfter > room.maxOverseas) {
    throw new Error(
      `Trade would put ${toTeamCode} over the Max Overseas limit of ${room.maxOverseas}.`,
    );
  }

  return {
    fromTeam,
    toTeam,
    offeredNames: offeredPlayerIds.map((id) => fromOwnedMap.get(id)!.name),
    requestedNames: requestedPlayerIds.map((id) => toOwnedMap.get(id)!.name),
  };
}

export async function proposeTrade(params: {
  roomCode: string;
  actorUid: string;
  input: TradeTermsInput;
}): Promise<RoomSnapshot> {
  const code = params.roomCode.trim().toUpperCase();

  return withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) throw new Error('Room not found.');
    if (room.status !== 'TRADING') {
      throw new Error('Trades can only be proposed while the Player Trading Window is open.');
    }

    const [actor] = await db
      .select()
      .from(roomParticipants)
      .where(
        and(eq(roomParticipants.roomId, room.id), eq(roomParticipants.userUid, params.actorUid)),
      )
      .limit(1);

    if (!actor || actor.isSpectator || !isValidTeamCode(actor.teamCode)) {
      throw new Error('Only human franchise owners can propose trades.');
    }

    if (!isValidTeamCode(params.input.toTeamCode)) {
      throw new Error('Select a valid target franchise.');
    }

    const offeredPlayerIds = normalizeIdArray(params.input.offeredPlayerIds);
    const requestedPlayerIds = normalizeIdArray(params.input.requestedPlayerIds);
    const cashFromProposerLakhs = Math.max(0, Math.round(Number(params.input.cashFromProposerLakhs ?? 0)));
    const cashFromReceiverLakhs = Math.max(0, Math.round(Number(params.input.cashFromReceiverLakhs ?? 0)));
    const message = String(params.input.message || '').trim().slice(0, 280);

    let tradeType: TradeType = VALID_TRADE_TYPES.has(params.input.tradeType as TradeType)
      ? (params.input.tradeType as TradeType)
      : 'CUSTOM';
    if (offeredPlayerIds.length === 0 && cashFromProposerLakhs > 0 && requestedPlayerIds.length > 0) {
      tradeType = 'PLAYER_PURCHASE';
    } else if (offeredPlayerIds.length > 1 || requestedPlayerIds.length > 1) {
      tradeType = 'MULTI_PLAYER';
    } else if (cashFromProposerLakhs > 0 || cashFromReceiverLakhs > 0) {
      tradeType = 'PLAYER_PLUS_CASH';
    } else if (offeredPlayerIds.length === 1 && requestedPlayerIds.length === 1) {
      tradeType = 'PLAYER_FOR_PLAYER';
    }

    const validated = await validateTradeState({
      room,
      fromTeamCode: actor.teamCode,
      toTeamCode: params.input.toTeamCode,
      offeredPlayerIds,
      requestedPlayerIds,
      cashFromProposerLakhs,
      cashFromReceiverLakhs,
    });

    await db.insert(roomTrades).values({
      roomId: room.id,
      tradeType,
      fromTeamCode: actor.teamCode,
      fromUid: actor.userUid,
      toTeamCode: validated.toTeam.teamCode!,
      toUid: validated.toTeam.userUid,
      offeredPlayerIds,
      requestedPlayerIds,
      cashFromProposerLakhs,
      cashFromReceiverLakhs,
      message,
      status: 'PENDING',
    });

    const offerSummary = [
      ...validated.offeredNames,
      ...(cashFromProposerLakhs > 0 ? [fmtLakhs(cashFromProposerLakhs)] : []),
    ].join(' + ');
    const reqSummary = [
      ...validated.requestedNames,
      ...(cashFromReceiverLakhs > 0 ? [fmtLakhs(cashFromReceiverLakhs)] : []),
    ].join(' + ');

    await recordAuctionEvent({
      roomId: room.id,
      roomCode: code,
      eventType: 'TRADE_PROPOSED',
      roundNumber: room.currentRound,
      lotNumber: room.currentLotNumber,
      teamCode: actor.teamCode,
      actorName: actor.displayName,
      commentary: `${actor.teamCode} proposed a trade to ${validated.toTeam.teamCode}: offering (${offerSummary}) for (${reqSummary}).`,
    });

    emitRoomNotification(code, {
      kind: 'TRADE',
      title: 'TRADE PROPOSAL RECEIVED!',
      message: `${actor.teamCode} offered ${offerSummary} to ${validated.toTeam.teamCode} for ${reqSummary}.`,
      targetTeamCode: validated.toTeam.teamCode as TeamCode,
    });

    await broadcastRoomSnapshot(code);
    const snapshot = await getRoomSnapshot(code);
    if (!snapshot) throw new Error('Room not found.');
    return snapshot;
  });
}

export async function respondToTrade(params: {
  roomCode: string;
  tradeId: number;
  actorUid: string;
  action: 'ACCEPT' | 'REJECT' | 'COUNTER' | 'CANCEL' | 'HOST_APPROVE' | 'HOST_REJECT';
  counterOffer?: Omit<TradeTermsInput, 'toTeamCode'>;
}): Promise<RoomSnapshot> {
  const code = params.roomCode.trim().toUpperCase();

  return withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) throw new Error('Room not found.');
    if (room.status !== 'TRADING') {
      throw new Error('The trading window is closed. No further trade actions are allowed.');
    }

    const [trade] = await db
      .select()
      .from(roomTrades)
      .where(and(eq(roomTrades.id, params.tradeId), eq(roomTrades.roomId, room.id)))
      .limit(1);

    if (!trade) throw new Error('Trade proposal not found.');

    const [actor] = await db
      .select()
      .from(roomParticipants)
      .where(
        and(eq(roomParticipants.roomId, room.id), eq(roomParticipants.userUid, params.actorUid)),
      )
      .limit(1);

    if (!actor) throw new Error('You are not a member of this room.');

    const isHost = room.hostUid === params.actorUid;
    const isProposer = !actor.isSpectator && actor.teamCode === trade.fromTeamCode;
    const isReceiver = !actor.isSpectator && actor.teamCode === trade.toTeamCode;

    if (params.action === 'CANCEL') {
      if (!isProposer) throw new Error('Only the proposing franchise can cancel this offer.');
      if (trade.status !== 'PENDING' && trade.status !== 'AWAITING_HOST') {
        throw new Error('This trade can no longer be cancelled.');
      }
      await db
        .update(roomTrades)
        .set({ status: 'CANCELLED', updatedAt: new Date() })
        .where(eq(roomTrades.id, trade.id));

      await broadcastRoomSnapshot(code);
      const snap = await getRoomSnapshot(code);
      if (!snap) throw new Error('Room not found.');
      return snap;
    }

    if (params.action === 'REJECT') {
      if (!isReceiver) {
        throw new Error('Only the receiving franchise can reject this trade proposal.');
      }
      if (trade.status !== 'PENDING') {
        throw new Error('This trade proposal is no longer pending.');
      }
      await db
        .update(roomTrades)
        .set({ status: 'REJECTED', updatedAt: new Date() })
        .where(eq(roomTrades.id, trade.id));

      await recordAuctionEvent({
        roomId: room.id,
        roomCode: code,
        eventType: 'TRADE_REJECTED',
        roundNumber: room.currentRound,
        lotNumber: room.currentLotNumber,
        teamCode: trade.toTeamCode as TeamCode,
        actorName: actor.displayName,
        commentary: `${trade.toTeamCode} declined the trade offer from ${trade.fromTeamCode}.`,
      });

      emitRoomNotification(code, {
        kind: 'TRADE',
        title: 'Trade Offer Declined',
        message: `${trade.toTeamCode} rejected the trade proposal from ${trade.fromTeamCode}.`,
        targetTeamCode: trade.fromTeamCode as TeamCode,
      });

      await broadcastRoomSnapshot(code);
      const snap = await getRoomSnapshot(code);
      if (!snap) throw new Error('Room not found.');
      return snap;
    }

    if (params.action === 'COUNTER') {
      if (!isReceiver) {
        throw new Error('Only the receiving franchise can send a counter offer.');
      }
      if (trade.status !== 'PENDING') {
        throw new Error('Only pending trade proposals can be countered.');
      }
      if (!params.counterOffer) {
        throw new Error('Counter offer details are required.');
      }

      const offeredPlayerIds = normalizeIdArray(params.counterOffer.offeredPlayerIds);
      const requestedPlayerIds = normalizeIdArray(params.counterOffer.requestedPlayerIds);
      const cashFromProposerLakhs = Math.max(
        0,
        Math.round(Number(params.counterOffer.cashFromProposerLakhs ?? 0)),
      );
      const cashFromReceiverLakhs = Math.max(
        0,
        Math.round(Number(params.counterOffer.cashFromReceiverLakhs ?? 0)),
      );
      const message = String(params.counterOffer.message || '').trim().slice(0, 280);

      const validated = await validateTradeState({
        room,
        fromTeamCode: trade.toTeamCode as TeamCode,
        toTeamCode: trade.fromTeamCode as TeamCode,
        offeredPlayerIds,
        requestedPlayerIds,
        cashFromProposerLakhs,
        cashFromReceiverLakhs,
      });

      let tradeType: TradeType = 'CUSTOM';
      if (offeredPlayerIds.length === 0 && cashFromProposerLakhs > 0) {
        tradeType = 'PLAYER_PURCHASE';
      } else if (offeredPlayerIds.length > 1 || requestedPlayerIds.length > 1) {
        tradeType = 'MULTI_PLAYER';
      } else if (cashFromProposerLakhs > 0 || cashFromReceiverLakhs > 0) {
        tradeType = 'PLAYER_PLUS_CASH';
      } else if (offeredPlayerIds.length === 1 && requestedPlayerIds.length === 1) {
        tradeType = 'PLAYER_FOR_PLAYER';
      }

      await db.transaction(async (tx) => {
        await tx
          .update(roomTrades)
          .set({ status: 'COUNTERED', updatedAt: new Date() })
          .where(eq(roomTrades.id, trade.id));

        await tx.insert(roomTrades).values({
          roomId: room.id,
          tradeType,
          fromTeamCode: trade.toTeamCode,
          fromUid: actor.userUid,
          toTeamCode: trade.fromTeamCode,
          toUid: trade.fromUid,
          offeredPlayerIds,
          requestedPlayerIds,
          cashFromProposerLakhs,
          cashFromReceiverLakhs,
          message: message || `Counter offer to Trade #${trade.id}`,
          status: 'PENDING',
          parentTradeId: trade.id,
        });
      });

      emitRoomNotification(code, {
        kind: 'TRADE',
        title: 'COUNTER OFFER RECEIVED!',
        message: `${trade.toTeamCode} sent a counter offer back to ${trade.fromTeamCode} (${validated.offeredNames.join(', ') || fmtLakhs(cashFromProposerLakhs)}).`,
        targetTeamCode: trade.fromTeamCode as TeamCode,
      });

      await broadcastRoomSnapshot(code);
      const snap = await getRoomSnapshot(code);
      if (!snap) throw new Error('Room not found.');
      return snap;
    }

    if (params.action === 'HOST_REJECT') {
      if (!isHost) throw new Error('Only the room host can reject an approval-pending trade.');
      if (trade.status !== 'AWAITING_HOST') {
        throw new Error('This trade is not awaiting host approval.');
      }
      await db
        .update(roomTrades)
        .set({ status: 'REJECTED', updatedAt: new Date() })
        .where(eq(roomTrades.id, trade.id));

      emitRoomNotification(code, {
        kind: 'TRADE',
        title: 'Trade Not Approved by Host',
        message: `Host declined the agreed trade between ${trade.fromTeamCode} and ${trade.toTeamCode}.`,
      });

      await broadcastRoomSnapshot(code);
      const snap = await getRoomSnapshot(code);
      if (!snap) throw new Error('Room not found.');
      return snap;
    }

    // ACCEPT or HOST_APPROVE
    const executeNow =
      (params.action === 'ACCEPT' && !room.requireHostTradeApproval) ||
      params.action === 'HOST_APPROVE';

    if (params.action === 'ACCEPT') {
      if (!isReceiver) {
        throw new Error('Only the receiving franchise can accept this trade proposal.');
      }
      if (trade.status !== 'PENDING') {
        throw new Error('This trade has already been processed and cannot execute twice.');
      }
    } else if (params.action === 'HOST_APPROVE') {
      if (!isHost) {
        throw new Error('Only the host can approve trades awaiting host review.');
      }
      if (trade.status !== 'AWAITING_HOST') {
        throw new Error('Only trades agreed by both franchises can be approved by the host.');
      }
    }

    // Re-validate ownership, purses, overseas & squad limits right before executing
    const offeredIds = Array.isArray(trade.offeredPlayerIds) ? trade.offeredPlayerIds : [];
    const requestedIds = Array.isArray(trade.requestedPlayerIds) ? trade.requestedPlayerIds : [];

    const validated = await validateTradeState({
      room,
      fromTeamCode: trade.fromTeamCode as TeamCode,
      toTeamCode: trade.toTeamCode as TeamCode,
      offeredPlayerIds: offeredIds,
      requestedPlayerIds: requestedIds,
      cashFromProposerLakhs: trade.cashFromProposerLakhs,
      cashFromReceiverLakhs: trade.cashFromReceiverLakhs,
    });

    if (!executeNow) {
      await db
        .update(roomTrades)
        .set({ status: 'AWAITING_HOST', updatedAt: new Date() })
        .where(and(eq(roomTrades.id, trade.id), eq(roomTrades.status, 'PENDING')));

      emitRoomNotification(code, {
        kind: 'TRADE',
        title: 'Trade Agreed — Awaiting Host Approval',
        message: `${trade.fromTeamCode} and ${trade.toTeamCode} agreed on a trade. Host approval required.`,
      });

      await broadcastRoomSnapshot(code);
      const snap = await getRoomSnapshot(code);
      if (!snap) throw new Error('Room not found.');
      return snap;
    }

    // Atomic execution inside DB transaction with double-execution guard
    const expectedStatus = params.action === 'HOST_APPROVE' ? 'AWAITING_HOST' : 'PENDING';
    const netCashToReceiver = trade.cashFromProposerLakhs - trade.cashFromReceiverLakhs;
    const now = new Date();

    await db.transaction(async (tx) => {
      const updatedTrade = await tx
        .update(roomTrades)
        .set({ status: 'ACCEPTED', executedAt: now, updatedAt: now })
        .where(and(eq(roomTrades.id, trade.id), eq(roomTrades.status, expectedStatus)))
        .returning({ id: roomTrades.id });

      if (updatedTrade.length === 0) {
        throw new Error('Trade was already executed or cancelled.');
      }

      // Transfer offered players: fromTeam -> toTeam
      if (offeredIds.length > 0) {
        const movedOffered = await tx
          .update(roomPlayerStates)
          .set({
            soldToTeamCode: validated.toTeam.teamCode,
            soldToUid: validated.toTeam.userUid,
            soldAt: now,
          })
          .where(
            and(
              eq(roomPlayerStates.roomId, room.id),
              inArray(roomPlayerStates.playerId, offeredIds),
              eq(roomPlayerStates.status, 'SOLD'),
              eq(roomPlayerStates.soldToTeamCode, validated.fromTeam.teamCode!),
            ),
          )
          .returning({ id: roomPlayerStates.id });

        if (movedOffered.length !== offeredIds.length) {
          throw new Error('Ownership changed before trade execution. Transaction rolled back.');
        }
      }

      // Transfer requested players: toTeam -> fromTeam
      if (requestedIds.length > 0) {
        const movedRequested = await tx
          .update(roomPlayerStates)
          .set({
            soldToTeamCode: validated.fromTeam.teamCode,
            soldToUid: validated.fromTeam.userUid,
            soldAt: now,
          })
          .where(
            and(
              eq(roomPlayerStates.roomId, room.id),
              inArray(roomPlayerStates.playerId, requestedIds),
              eq(roomPlayerStates.status, 'SOLD'),
              eq(roomPlayerStates.soldToTeamCode, validated.toTeam.teamCode!),
            ),
          )
          .returning({ id: roomPlayerStates.id });

        if (movedRequested.length !== requestedIds.length) {
          throw new Error('Ownership changed before trade execution. Transaction rolled back.');
        }
      }

      // Adjust purses & trade cash ledger if cash moved
      if (netCashToReceiver !== 0) {
        await tx
          .update(roomParticipants)
          .set({
            remainingPurseLakhs: validated.fromTeam.remainingPurseLakhs - netCashToReceiver,
            tradeCashNetLakhs: (validated.fromTeam.tradeCashNetLakhs ?? 0) - netCashToReceiver,
          })
          .where(eq(roomParticipants.id, validated.fromTeam.id));

        await tx
          .update(roomParticipants)
          .set({
            remainingPurseLakhs: validated.toTeam.remainingPurseLakhs + netCashToReceiver,
            tradeCashNetLakhs: (validated.toTeam.tradeCashNetLakhs ?? 0) + netCashToReceiver,
          })
          .where(eq(roomParticipants.id, validated.toTeam.id));
      }

      // Cancel any other pending trades that reference any player whose ownership just changed
      const movedPlayerIds = new Set([...offeredIds, ...requestedIds]);
      const otherOpenTrades = await tx
        .select()
        .from(roomTrades)
        .where(
          and(
            eq(roomTrades.roomId, room.id),
            inArray(roomTrades.status, ['PENDING', 'AWAITING_HOST']),
          ),
        );

      for (const other of otherOpenTrades) {
        const involved = [
          ...(Array.isArray(other.offeredPlayerIds) ? other.offeredPlayerIds : []),
          ...(Array.isArray(other.requestedPlayerIds) ? other.requestedPlayerIds : []),
        ];
        if (involved.some((pid) => movedPlayerIds.has(pid))) {
          await tx
            .update(roomTrades)
            .set({ status: 'CANCELLED', updatedAt: now })
            .where(eq(roomTrades.id, other.id));
        }
      }
    });

    const fromSends = [
      ...validated.offeredNames,
      ...(trade.cashFromProposerLakhs > 0 ? [fmtLakhs(trade.cashFromProposerLakhs)] : []),
    ].join(' + ');
    const toSends = [
      ...validated.requestedNames,
      ...(trade.cashFromReceiverLakhs > 0 ? [fmtLakhs(trade.cashFromReceiverLakhs)] : []),
    ].join(' + ');

    await recordAuctionEvent({
      roomId: room.id,
      roomCode: code,
      eventType: 'TRADE_COMPLETED',
      roundNumber: room.currentRound,
      lotNumber: room.currentLotNumber,
      teamCode: trade.fromTeamCode as TeamCode,
      commentary: `TRADE COMPLETE! ${trade.fromTeamCode} sent (${fromSends}) to ${trade.toTeamCode} in exchange for (${toSends}).`,
      mirrorToChat: true,
    });

    emitRoomNotification(code, {
      kind: 'TRADE',
      title: 'TRADE COMPLETED!',
      message: `${trade.fromTeamCode} ⇄ ${trade.toTeamCode}: ${fromSends} for ${toSends}.`,
    });

    await broadcastRoomSnapshot(code);
    const snapshot = await getRoomSnapshot(code);
    if (!snapshot) throw new Error('Room not found.');
    return snapshot;
  });
}

export async function saveFranchisePlayingXi(params: {
  roomCode: string;
  actorUid: string;
  input: PlayingXiInput;
}): Promise<RoomSnapshot> {
  const code = params.roomCode.trim().toUpperCase();

  return withRoomLock(code, async () => {
    const [room] = await db.select().from(auctionRooms).where(eq(auctionRooms.code, code)).limit(1);
    if (!room) throw new Error('Room not found.');
    if (room.status !== 'SQUAD_SELECTION' && room.status !== 'COMPLETED') {
      throw new Error('Playing XI selection opens after the Trading Window closes.');
    }

    const [participant] = await db
      .select()
      .from(roomParticipants)
      .where(
        and(eq(roomParticipants.roomId, room.id), eq(roomParticipants.userUid, params.actorUid)),
      )
      .limit(1);

    if (!participant || participant.isSpectator || !isValidTeamCode(participant.teamCode)) {
      throw new Error('Only human franchise owners can configure a Playing XI.');
    }

    const teamCode = participant.teamCode;

    // Fetch authoritative owned squad from DB
    const ownedRows = await db
      .select({ state: roomPlayerStates, player: players })
      .from(roomPlayerStates)
      .innerJoin(players, eq(roomPlayerStates.playerId, players.id))
      .where(
        and(
          eq(roomPlayerStates.roomId, room.id),
          eq(roomPlayerStates.status, 'SOLD'),
          eq(roomPlayerStates.soldToTeamCode, teamCode),
        ),
      );

    const squad: SquadPlayer[] = ownedRows.map(({ state, player }) => ({
      playerId: player.id,
      name: player.name,
      nationality: player.nationality,
      isOverseas: player.isOverseas,
      role: player.role as PlayerRole,
      detailedCategory: player.detailedCategory as DetailedPlayerCategory,
      sourceType: player.sourceType as PlayerSourceType,
      cappedStatus: player.cappedStatus as 'Capped' | 'Uncapped',
      battingStyle: player.battingStyle,
      bowlingStyle: player.bowlingStyle,
      basePriceLakhs: player.basePriceLakhs,
      soldPriceLakhs: state.soldPriceLakhs ?? player.basePriceLakhs,
      auctionSet: player.auctionSet,
      soldAt: state.soldAt ? state.soldAt.toISOString() : null,
    }));

    const playingXiPlayerIds = normalizeIdArray(params.input.playingXiPlayerIds);
    const xiSet = new Set(playingXiPlayerIds);
    const substitutePlayerIds = normalizeIdArray(params.input.substitutePlayerIds).filter(
      (id) => !xiSet.has(id),
    );
    // Ensure any remaining squad players not in XI or explicitly listed substitutes are appended to substitutes
    const subSet = new Set(substitutePlayerIds);
    for (const sp of squad) {
      if (!xiSet.has(sp.playerId) && !subSet.has(sp.playerId)) {
        substitutePlayerIds.push(sp.playerId);
      }
    }

    const cleanRoles: Record<string, string> = {};
    if (params.input.battingOrderRoles && typeof params.input.battingOrderRoles === 'object') {
      for (const pid of playingXiPlayerIds) {
        const val = params.input.battingOrderRoles[String(pid)];
        if (typeof val === 'string' && val.trim()) {
          cleanRoles[String(pid)] = val.trim().slice(0, 40);
        }
      }
    }

    const formationLayout: FormationLayoutId = VALID_FORMATIONS.has(params.input.formationLayout)
      ? params.input.formationLayout
      : 'CLASSIC_T20';

    const confirm = Boolean(params.input.isConfirmed);

    const validation = validatePlayingXi(
      squad,
      {
        playingXiPlayerIds,
        battingOrderRoles: cleanRoles,
        substitutePlayerIds,
        captainPlayerId: params.input.captainPlayerId ?? null,
        viceCaptainPlayerId: params.input.viceCaptainPlayerId ?? null,
        wicketkeeperPlayerId: params.input.wicketkeeperPlayerId ?? null,
        impactPlayerId: params.input.impactPlayerId ?? null,
        formationLayout,
        isConfirmed: confirm,
      },
      confirm,
    );

    if (!validation.valid) {
      throw new Error(validation.errors[0] || 'Invalid Playing XI configuration.');
    }

    const now = new Date();
    await db
      .insert(franchisePlayingXis)
      .values({
        roomId: room.id,
        teamCode,
        ownerUid: participant.userUid,
        playingXiPlayerIds,
        battingOrderRoles: cleanRoles,
        substitutePlayerIds,
        captainPlayerId: params.input.captainPlayerId ?? null,
        viceCaptainPlayerId: params.input.viceCaptainPlayerId ?? null,
        wicketkeeperPlayerId: params.input.wicketkeeperPlayerId ?? null,
        impactPlayerId: params.input.impactPlayerId ?? null,
        formationLayout,
        isConfirmed: confirm,
        confirmedAt: confirm ? now : null,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [franchisePlayingXis.roomId, franchisePlayingXis.teamCode],
        set: {
          ownerUid: participant.userUid,
          playingXiPlayerIds,
          battingOrderRoles: cleanRoles,
          substitutePlayerIds,
          captainPlayerId: params.input.captainPlayerId ?? null,
          viceCaptainPlayerId: params.input.viceCaptainPlayerId ?? null,
          wicketkeeperPlayerId: params.input.wicketkeeperPlayerId ?? null,
          impactPlayerId: params.input.impactPlayerId ?? null,
          formationLayout,
          isConfirmed: confirm,
          confirmedAt: confirm ? now : null,
          updatedAt: now,
        },
      });

    if (confirm) {
      await recordAuctionEvent({
        roomId: room.id,
        roomCode: code,
        eventType: 'XI_CONFIRMED',
        roundNumber: room.currentRound,
        lotNumber: room.currentLotNumber,
        teamCode,
        actorName: participant.displayName,
        commentary: `${teamCode} (${participant.displayName}) confirmed their Official IPL 2027 Final Playing XI!`,
        mirrorToChat: true,
      });

      emitRoomNotification(code, {
        kind: 'PHASE',
        title: `${teamCode} Playing XI Confirmed!`,
        message: `${participant.displayName} locked in their final Playing XI and Team Report.`,
      });
    }

    await broadcastRoomSnapshot(code);
    const snapshot = await getRoomSnapshot(code);
    if (!snapshot) throw new Error('Room not found.');
    return snapshot;
  });
}
