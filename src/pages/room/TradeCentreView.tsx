import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BellRing,
  Check,
  Clock,
  IndianRupee,
  RefreshCw,
  Send,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { FranchiseCrest } from '../../components/FranchiseCrest.tsx';
import { formatLakhs } from '../../shared/auctionRules.ts';
import { getFranchise, type TeamCode } from '../../shared/franchises.ts';
import type {
  ParticipantState,
  RoomSnapshot,
  TradeProposalEntry,
  TradeType,
} from '../../shared/types.ts';

interface TradeCentreViewProps {
  room: RoomSnapshot;
  myParticipant: ParticipantState | null;
  isHost: boolean;
  clockOffsetMs: number;
  onRoomUpdated: (snap: RoomSnapshot) => void;
}

type TradeLedgerTab = 'PENDING' | 'COMPLETED' | 'DECLINED' | 'ALL';

const TRADE_MODES: Array<{ id: TradeType; label: string; desc: string }> = [
  { id: 'PLAYER_FOR_PLAYER', label: 'Player for Player', desc: '1-for-1 direct swap' },
  { id: 'PLAYER_PLUS_CASH', label: 'Player + Money', desc: 'Swap with cash adjustment' },
  { id: 'MULTI_PLAYER', label: 'Multiple Players', desc: 'Package exchange (2+ players)' },
  { id: 'PLAYER_PURCHASE', label: 'Player Purchase', desc: 'Buy a player for cash only' },
  { id: 'CUSTOM', label: 'Custom Proposal', desc: 'Any valid player & cash combo' },
];

export function TradeCentreView({
  room,
  myParticipant,
  isHost,
  clockOffsetMs,
  onRoomUpdated,
}: TradeCentreViewProps) {
  const isTradingOpen = room.status === 'TRADING';
  const myTeamCode = myParticipant && !myParticipant.isSpectator ? myParticipant.teamCode : null;

  const otherFranchises = useMemo(
    () => room.participants.filter((p) => p.teamCode && p.teamCode !== myTeamCode),
    [room.participants, myTeamCode],
  );

  const [tradeMode, setTradeMode] = useState<TradeType>('PLAYER_FOR_PLAYER');
  const [targetTeamCode, setTargetTeamCode] = useState<TeamCode | ''>(
    otherFranchises[0]?.teamCode ?? '',
  );
  const [offeredIds, setOfferedIds] = useState<number[]>([]);
  const [requestedIds, setRequestedIds] = useState<number[]>([]);
  const [cashDirection, setCashDirection] = useState<'NONE' | 'I_PAY' | 'THEY_PAY'>('NONE');
  const [cashAmountLakhs, setCashAmountLakhs] = useState<number>(100);
  const [message, setMessage] = useState('');

  const [ledgerTab, setLedgerTab] = useState<TradeLedgerTab>('PENDING');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Counter-offer modal state
  const [counterTarget, setCounterTarget] = useState<TradeProposalEntry | null>(null);
  const [counterOfferedIds, setCounterOfferedIds] = useState<number[]>([]);
  const [counterRequestedIds, setCounterRequestedIds] = useState<number[]>([]);
  const [counterCashDir, setCounterCashDir] = useState<'NONE' | 'I_PAY' | 'THEY_PAY'>('NONE');
  const [counterCashLakhs, setCounterCashLakhs] = useState<number>(100);
  const [counterMessage, setCounterMessage] = useState('');

  // Live trading window countdown
  const [remainingSec, setRemainingSec] = useState<number | null>(null);
  useEffect(() => {
    if (!room.tradingEndsAt || !isTradingOpen) {
      setRemainingSec(null);
      return;
    }
    const update = () => {
      const targetMs = new Date(room.tradingEndsAt!).getTime();
      const nowMs = Date.now() + clockOffsetMs;
      setRemainingSec(Math.max(0, Math.floor((targetMs - nowMs) / 1000)));
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [room.tradingEndsAt, isTradingOpen, clockOffsetMs]);

  useEffect(() => {
    if (!targetTeamCode && otherFranchises[0]?.teamCode) {
      setTargetTeamCode(otherFranchises[0].teamCode);
    }
  }, [otherFranchises, targetTeamCode]);

  const targetParticipant = useMemo(
    () => otherFranchises.find((p) => p.teamCode === targetTeamCode) ?? null,
    [otherFranchises, targetTeamCode],
  );

  // Adjust UI helpers when switching preset trade mode
  const handleSelectMode = (mode: TradeType) => {
    setTradeMode(mode);
    if (mode === 'PLAYER_PURCHASE') {
      setOfferedIds([]);
      setCashDirection('I_PAY');
      if (cashAmountLakhs <= 0) setCashAmountLakhs(200);
    } else if (mode === 'PLAYER_FOR_PLAYER') {
      setCashDirection('NONE');
      setOfferedIds((prev) => prev.slice(0, 1));
      setRequestedIds((prev) => prev.slice(0, 1));
    } else if (mode === 'PLAYER_PLUS_CASH') {
      if (cashDirection === 'NONE') setCashDirection('I_PAY');
    }
  };

  const togglePlayerId = (
    list: number[],
    setter: (next: number[]) => void,
    pid: number,
    singleOnly: boolean,
  ) => {
    if (list.includes(pid)) {
      setter(list.filter((id) => id !== pid));
    } else if (singleOnly || !room.rules.allowMultiPlayerTrades) {
      setter([pid]);
    } else {
      setter([...list, pid]);
    }
  };

  const handlePropose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetTeamCode) {
      setError('Select a target franchise.');
      return;
    }
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const cashFromProposerLakhs =
        room.rules.allowCashTrades && cashDirection === 'I_PAY' ? Math.max(0, cashAmountLakhs) : 0;
      const cashFromReceiverLakhs =
        room.rules.allowCashTrades && cashDirection === 'THEY_PAY'
          ? Math.max(0, cashAmountLakhs)
          : 0;

      const res = await apiRequest<{ room: RoomSnapshot }>(
        `/api/rooms/${encodeURIComponent(room.code)}/trades`,
        {
          method: 'POST',
          body: {
            toTeamCode: targetTeamCode,
            tradeType: tradeMode,
            offeredPlayerIds: tradeMode === 'PLAYER_PURCHASE' ? [] : offeredIds,
            requestedPlayerIds: requestedIds,
            cashFromProposerLakhs,
            cashFromReceiverLakhs,
            message,
          },
        },
      );
      onRoomUpdated(res.room);
      setOfferedIds([]);
      setRequestedIds([]);
      setMessage('');
      setFeedback(`Trade proposal sent to ${targetTeamCode}! Waiting for their response.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Trade proposal failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRespond = async (
    tradeId: number,
    action: 'ACCEPT' | 'REJECT' | 'CANCEL' | 'HOST_APPROVE' | 'HOST_REJECT',
  ) => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{ room: RoomSnapshot }>(
        `/api/rooms/${encodeURIComponent(room.code)}/trades/${tradeId}/respond`,
        {
          method: 'POST',
          body: { action },
        },
      );
      onRoomUpdated(res.room);
      setFeedback(
        action === 'ACCEPT' || action === 'HOST_APPROVE'
          ? 'Trade executed! Squads and franchise purses updated instantly.'
          : action === 'REJECT' || action === 'HOST_REJECT'
            ? 'Trade proposal declined.'
            : 'Trade proposal cancelled.',
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Trade response failed.');
    } finally {
      setBusy(false);
    }
  };

  const openCounterModal = (trade: TradeProposalEntry) => {
    setCounterTarget(trade);
    // Swapped perspective: I (the original receiver) now offer what they requested, and request what they offered
    setCounterOfferedIds([...trade.requestedPlayerIds]);
    setCounterRequestedIds([...trade.offeredPlayerIds]);
    if (trade.cashFromProposerLakhs > 0) {
      setCounterCashDir('THEY_PAY');
      setCounterCashLakhs(trade.cashFromProposerLakhs);
    } else if (trade.cashFromReceiverLakhs > 0) {
      setCounterCashDir('I_PAY');
      setCounterCashLakhs(trade.cashFromReceiverLakhs);
    } else {
      setCounterCashDir('NONE');
      setCounterCashLakhs(100);
    }
    setCounterMessage('');
  };

  const submitCounterOffer = async () => {
    if (!counterTarget) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{ room: RoomSnapshot }>(
        `/api/rooms/${encodeURIComponent(room.code)}/trades/${counterTarget.id}/respond`,
        {
          method: 'POST',
          body: {
            action: 'COUNTER',
            counterOffer: {
              offeredPlayerIds: counterOfferedIds,
              requestedPlayerIds: counterRequestedIds,
              cashFromProposerLakhs:
                room.rules.allowCashTrades && counterCashDir === 'I_PAY' ? counterCashLakhs : 0,
              cashFromReceiverLakhs:
                room.rules.allowCashTrades && counterCashDir === 'THEY_PAY' ? counterCashLakhs : 0,
              message: counterMessage,
            },
          },
        },
      );
      onRoomUpdated(res.room);
      setCounterTarget(null);
      setFeedback(`Counter offer sent back to ${counterTarget.fromTeamCode}!`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Counter offer failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePhaseAction = async (endpoint: 'close-trading' | 'reopen-trading') => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ room: RoomSnapshot }>(
        `/api/rooms/${encodeURIComponent(room.code)}/phases/${endpoint}`,
        { method: 'POST' },
      );
      onRoomUpdated(res.room);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Phase transition failed.');
    } finally {
      setBusy(false);
    }
  };

  const incomingPending = useMemo(
    () =>
      room.trades.filter((t) => t.status === 'PENDING' && myTeamCode && t.toTeamCode === myTeamCode),
    [room.trades, myTeamCode],
  );

  const awaitingHostTrades = useMemo(
    () => room.trades.filter((t) => t.status === 'AWAITING_HOST'),
    [room.trades],
  );

  const filteredTrades = useMemo(() => {
    if (ledgerTab === 'PENDING') {
      return room.trades.filter((t) => t.status === 'PENDING' || t.status === 'AWAITING_HOST');
    }
    if (ledgerTab === 'COMPLETED') {
      return room.trades.filter((t) => t.status === 'ACCEPTED');
    }
    if (ledgerTab === 'DECLINED') {
      return room.trades.filter(
        (t) => t.status === 'REJECTED' || t.status === 'COUNTERED' || t.status === 'CANCELLED',
      );
    }
    return room.trades;
  }, [room.trades, ledgerTab]);

  const myCompletedTrades = useMemo(
    () =>
      myTeamCode
        ? room.trades.filter(
            (t) =>
              t.status === 'ACCEPTED' &&
              (t.fromTeamCode === myTeamCode || t.toTeamCode === myTeamCode),
          ).length
        : 0,
    [room.trades, myTeamCode],
  );

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const counterOpponent = counterTarget
    ? room.participants.find((p) => p.teamCode === counterTarget.fromTeamCode) ?? null
    : null;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      {/* Phase Transition Hero Banner */}
      <section className="rounded-xl border border-[#D9A441]/30 bg-gradient-to-r from-[#111727] via-[#0D121F] to-[#111727] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded bg-[#D9A441]/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#F4D078]">
              <ArrowLeftRight className="h-3.5 w-3.5" />
              {isTradingOpen ? 'Player Trading Window LIVE' : `Trading Window (${room.status})`}
            </div>
            <h2 className="mt-2 font-display text-2xl font-bold uppercase tracking-wide text-white sm:text-3xl">
              {isTradingOpen
                ? 'THE AUCTION IS COMPLETE! NOW ENTER THE PLAYER TRADING WINDOW.'
                : 'Franchise Trade Centre & Deal History'}
            </h2>
            <p className="mt-1 text-sm text-slate-300">
              100% Human-to-Human negotiations. Both franchises must agree before any player or cash transfers.
              {myTeamCode && (
                <span className="ml-2 font-mono text-xs text-[#F4D078]">
                  ({myTeamCode} Completed Trades: {myCompletedTrades}/{room.rules.maxTradesPerTeam})
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isTradingOpen && remainingSec !== null && (
              <div className="rounded-lg border border-white/15 bg-[#06080D] px-4 py-2 text-center">
                <div className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  <Clock className="h-3 w-3 text-[#D9A441]" />
                  Window Timer
                </div>
                <div className="font-mono text-xl font-bold text-[#F4D078]">
                  {formatTimer(remainingSec)}
                </div>
              </div>
            )}

            {isHost && isTradingOpen && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handlePhaseAction('close-trading')}
                className="rounded-lg bg-emerald-500 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#06080D] transition hover:bg-emerald-400 disabled:opacity-50"
              >
                Close Trading → Final Squad Selection
              </button>
            )}
            {isHost && (room.status === 'SQUAD_SELECTION' || room.status === 'COMPLETED') && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handlePhaseAction('reopen-trading')}
                className="rounded-lg border border-[#D9A441]/50 bg-[#D9A441]/15 px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#F4D078] hover:bg-[#D9A441]/25"
              >
                Reopen Trading Window
              </button>
            )}
          </div>
        </div>
      </section>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-sm text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}
      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-sm text-emerald-200">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Incoming Trade Proposal Alert Cards */}
      {isTradingOpen && incomingPending.length > 0 && (
        <section className="space-y-3 rounded-xl border-2 border-[#D9A441]/60 bg-[#D9A441]/10 p-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#F4D078]">
            <BellRing className="h-4 w-4 animate-bounce" />
            TRADE PROPOSAL RECEIVED! ({incomingPending.length} Action Required)
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {incomingPending.map((trade) => (
              <div
                key={trade.id}
                className="rounded-xl border border-white/15 bg-[#0D121F] p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FranchiseCrest code={trade.fromTeamCode} size="sm" />
                    <div>
                      <div className="text-sm font-bold text-white">
                        Offer from {trade.fromTeamCode} ({trade.fromOwnerName})
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {trade.tradeType.replace(/_/g, ' ')}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-xs text-slate-500">#{trade.id}</span>
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-lg bg-[#06080D] p-3 text-xs">
                  <div>
                    <div className="font-semibold uppercase text-emerald-400">You Receive</div>
                    <ul className="mt-1 space-y-1 text-slate-200">
                      {trade.offeredPlayers.map((p) => (
                        <li key={p.playerId}>
                          • {p.name} <span className="text-slate-400">({p.role})</span>
                        </li>
                      ))}
                      {trade.cashFromProposerLakhs > 0 && (
                        <li className="font-mono font-bold text-emerald-300">
                          + {formatLakhs(trade.cashFromProposerLakhs)} Cash
                        </li>
                      )}
                    </ul>
                  </div>
                  <div>
                    <div className="font-semibold uppercase text-rose-400">You Send</div>
                    <ul className="mt-1 space-y-1 text-slate-200">
                      {trade.requestedPlayers.map((p) => (
                        <li key={p.playerId}>
                          • {p.name} <span className="text-slate-400">({p.role})</span>
                        </li>
                      ))}
                      {trade.cashFromReceiverLakhs > 0 && (
                        <li className="font-mono font-bold text-rose-300">
                          + {formatLakhs(trade.cashFromReceiverLakhs)} Cash
                        </li>
                      )}
                    </ul>
                  </div>
                </div>

                {trade.message && (
                  <p className="rounded bg-white/5 px-3 py-1.5 text-xs italic text-slate-300">
                    "{trade.message}"
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRespond(trade.id, 'ACCEPT')}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-[#06080D] hover:bg-emerald-400 disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    ACCEPT
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => openCounterModal(trade)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-2 text-xs font-bold text-white hover:bg-[#3B82F6] disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    COUNTER OFFER
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRespond(trade.id, 'REJECT')}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" />
                    REJECT
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Host Approval Queue (when enabled in settings) */}
      {isHost && isTradingOpen && awaitingHostTrades.length > 0 && (
        <section className="space-y-3 rounded-xl border border-blue-500/40 bg-blue-500/10 p-5">
          <div className="text-xs font-bold uppercase tracking-wider text-blue-300">
            Host Approval Required ({awaitingHostTrades.length} Agreed Trades)
          </div>
          {awaitingHostTrades.map((t) => (
            <div
              key={t.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#0D121F] p-3.5 text-xs"
            >
              <div className="text-slate-200">
                <strong>{t.fromTeamCode}</strong> sends{' '}
                {t.offeredPlayers.map((p) => p.name).join(', ') || 'Cash'}
                {t.cashFromProposerLakhs > 0 ? ` + ${formatLakhs(t.cashFromProposerLakhs)}` : ''}{' '}
                ⇄ <strong>{t.toTeamCode}</strong> sends{' '}
                {t.requestedPlayers.map((p) => p.name).join(', ') || 'Cash'}
                {t.cashFromReceiverLakhs > 0 ? ` + ${formatLakhs(t.cashFromReceiverLakhs)}` : ''}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRespond(t.id, 'HOST_APPROVE')}
                  className="rounded-lg bg-emerald-500 px-3 py-1.5 font-bold text-[#06080D] hover:bg-emerald-400"
                >
                  Approve Trade
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRespond(t.id, 'HOST_REJECT')}
                  className="rounded-lg border border-rose-500/40 px-3 py-1.5 font-bold text-rose-300 hover:bg-rose-500/15"
                >
                  Decline
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Trade Proposal Composer (Active when Trading Window Open & User Owns a Franchise) */}
      {isTradingOpen && myParticipant && myTeamCode && (
        <form
          onSubmit={handlePropose}
          className="rounded-xl border border-white/10 bg-[#0D121F] p-5 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-xl font-bold uppercase tracking-wide text-white">
                Propose a Trade
              </h3>
              <p className="text-xs text-slate-400">
                Select trade type, choose target franchise, pick players & optional cash adjustment.
              </p>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#06080D] px-3 py-1.5 text-xs">
              <span className="text-slate-400">Your Purse: </span>
              <span className="font-mono font-bold text-[#F4D078]">
                {formatLakhs(myParticipant.remainingPurseLakhs)}
              </span>
            </div>
          </div>

          {/* 5 Trade Type Selector */}
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {TRADE_MODES.map((m) => {
              const disabled =
                (m.id === 'MULTI_PLAYER' && !room.rules.allowMultiPlayerTrades) ||
                ((m.id === 'PLAYER_PLUS_CASH' || m.id === 'PLAYER_PURCHASE') &&
                  !room.rules.allowCashTrades);
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleSelectMode(m.id)}
                  className={`rounded-lg border p-2.5 text-left transition ${
                    tradeMode === m.id
                      ? 'border-[#D9A441] bg-[#D9A441]/15 text-white'
                      : 'border-white/10 bg-[#06080D] text-slate-300 hover:bg-white/5'
                  } disabled:cursor-not-allowed disabled:opacity-40`}
                >
                  <div className="text-xs font-bold">{m.label}</div>
                  <div className="text-[11px] text-slate-400">{m.desc}</div>
                </button>
              );
            })}
          </div>

          {/* Target Franchise Selector */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Target Franchise
            </label>
            <div className="flex flex-wrap gap-2">
              {otherFranchises.map((p) => {
                const tc = p.teamCode!;
                const active = targetTeamCode === tc;
                return (
                  <button
                    key={tc}
                    type="button"
                    onClick={() => {
                      setTargetTeamCode(tc);
                      setRequestedIds([]);
                    }}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                      active
                        ? 'border-[#D9A441] bg-[#D9A441]/15 text-white'
                        : 'border-white/10 bg-[#06080D] text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <FranchiseCrest code={tc} size="sm" />
                    <div className="text-left">
                      <div>{tc}</div>
                      <div className="font-mono text-[10px] text-slate-400">
                        {p.totalPlayers}P · {formatLakhs(p.remainingPurseLakhs)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Side-by-Side Player Selection */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Offered Players (My Squad) */}
            <div className="rounded-xl border border-white/10 bg-[#06080D] p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  {tradeMode === 'PLAYER_PURCHASE'
                    ? 'Player Purchase Mode (Cash Only Offer)'
                    : `Your Players to Offer (${offeredIds.length} Selected)`}
                </span>
                <span className="text-[11px] text-slate-400">
                  {myTeamCode} Squad ({myParticipant.squad.length})
                </span>
              </div>

              {tradeMode === 'PLAYER_PURCHASE' ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  You are buying player(s) from {targetTeamCode || 'the target franchise'} using
                  cash from your remaining purse.
                </p>
              ) : myParticipant.squad.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  You have no players in your squad yet.
                </p>
              ) : (
                <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                  {myParticipant.squad.map((sp) => {
                    const checked = offeredIds.includes(sp.playerId);
                    return (
                      <button
                        key={sp.playerId}
                        type="button"
                        onClick={() =>
                          togglePlayerId(
                            offeredIds,
                            setOfferedIds,
                            sp.playerId,
                            tradeMode === 'PLAYER_FOR_PLAYER',
                          )
                        }
                        className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${
                          checked
                            ? 'border-emerald-500/60 bg-emerald-500/15 text-white'
                            : 'border-white/5 bg-[#0D121F] text-slate-300 hover:border-white/20'
                        }`}
                      >
                        <div>
                          <div className="font-semibold">
                            {sp.name}{' '}
                            {sp.isOverseas && (
                              <span className="ml-1 rounded bg-blue-500/20 px-1 text-[10px] text-blue-300">
                                OS
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">{sp.detailedCategory}</div>
                        </div>
                        <span className="font-mono font-semibold text-slate-200">
                          {formatLakhs(sp.soldPriceLakhs)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Requested Players (Target Squad) */}
            <div className="rounded-xl border border-white/10 bg-[#06080D] p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#F4D078]">
                  Players Requested ({requestedIds.length} Selected)
                </span>
                <span className="text-[11px] text-slate-400">
                  {targetParticipant
                    ? `${targetParticipant.teamCode} Squad (${targetParticipant.squad.length})`
                    : 'Select target franchise'}
                </span>
              </div>

              {!targetParticipant || targetParticipant.squad.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  Target franchise has no players available.
                </p>
              ) : (
                <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                  {targetParticipant.squad.map((sp) => {
                    const checked = requestedIds.includes(sp.playerId);
                    return (
                      <button
                        key={sp.playerId}
                        type="button"
                        onClick={() =>
                          togglePlayerId(
                            requestedIds,
                            setRequestedIds,
                            sp.playerId,
                            tradeMode === 'PLAYER_FOR_PLAYER',
                          )
                        }
                        className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${
                          checked
                            ? 'border-[#D9A441] bg-[#D9A441]/15 text-white'
                            : 'border-white/5 bg-[#0D121F] text-slate-300 hover:border-white/20'
                        }`}
                      >
                        <div>
                          <div className="font-semibold">
                            {sp.name}{' '}
                            {sp.isOverseas && (
                              <span className="ml-1 rounded bg-blue-500/20 px-1 text-[10px] text-blue-300">
                                OS
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">{sp.detailedCategory}</div>
                        </div>
                        <span className="font-mono font-semibold text-slate-200">
                          {formatLakhs(sp.soldPriceLakhs)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Cash Adjustment & Note */}
          <div className="grid gap-4 md:grid-cols-3">
            {room.rules.allowCashTrades && tradeMode !== 'PLAYER_FOR_PLAYER' && (
              <>
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-400">Cash Direction</span>
                  <select
                    value={cashDirection}
                    disabled={tradeMode === 'PLAYER_PURCHASE'}
                    onChange={(e) =>
                      setCashDirection(e.target.value as 'NONE' | 'I_PAY' | 'THEY_PAY')
                    }
                    className="w-full rounded-lg border border-white/10 bg-[#06080D] px-3 py-2 text-xs text-white"
                  >
                    {tradeMode !== 'PLAYER_PURCHASE' && <option value="NONE">No Cash</option>}
                    <option value="I_PAY">{myTeamCode} Pays Cash</option>
                    {tradeMode !== 'PLAYER_PURCHASE' && (
                      <option value="THEY_PAY">{targetTeamCode || 'Target'} Pays Cash</option>
                    )}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-400">
                    Cash Amount (₹ Lakhs) — {cashDirection !== 'NONE' ? formatLakhs(cashAmountLakhs) : '₹0'}
                  </span>
                  <div className="relative">
                    <IndianRupee className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="number"
                      min={0}
                      step={25}
                      disabled={cashDirection === 'NONE'}
                      value={cashAmountLakhs}
                      onChange={(e) => setCashAmountLakhs(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-lg border border-white/10 bg-[#06080D] py-2 pl-8 pr-3 font-mono text-xs text-white disabled:opacity-40"
                    />
                  </div>
                </label>
              </>
            )}

            <label
              className={`block space-y-1.5 ${
                !room.rules.allowCashTrades || tradeMode === 'PLAYER_FOR_PLAYER'
                  ? 'md:col-span-3'
                  : ''
              }`}
            >
              <span className="text-xs font-semibold text-slate-400">
                Optional Message to {targetTeamCode || 'Franchise'}
              </span>
              <input
                type="text"
                maxLength={280}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="e.g. Great balance boost for both squads — open to counter!"
                className="w-full rounded-lg border border-white/10 bg-[#06080D] px-3 py-2 text-xs text-white placeholder-slate-500"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Users className="h-4 w-4 text-[#D9A441]" />
              Server validates ownership, purse, overseas cap ({room.rules.maxOverseas}), and squad
              limit ({room.rules.maxSquadSize}) atomically.
            </div>
            <button
              type="submit"
              disabled={busy || !targetTeamCode}
              className="inline-flex items-center gap-2 rounded-lg bg-[#D9A441] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#06080D] transition hover:bg-[#E7B85B] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {busy ? 'Sending...' : 'Send Trade Proposal'}
            </button>
          </div>
        </form>
      )}

      {/* Trade Ledger & Full History */}
      <section className="rounded-xl border border-white/10 bg-[#0D121F] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-xl font-bold uppercase tracking-wide text-white">
            Room Trade Ledger ({room.trades.length})
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'PENDING', label: 'Pending' },
                { id: 'COMPLETED', label: 'Completed' },
                { id: 'DECLINED', label: 'Rejected / Countered' },
                { id: 'ALL', label: 'All History' },
              ] as Array<{ id: TradeLedgerTab; label: string }>
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setLedgerTab(t.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  ledgerTab === t.id
                    ? 'bg-[#D9A441] text-[#06080D]'
                    : 'border border-white/10 bg-[#06080D] text-slate-300 hover:bg-white/5'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {filteredTrades.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">
            No trades recorded in this filter yet.
          </p>
        ) : (
          <div className="space-y-3">
            {filteredTrades.map((trade) => {
              const fromF = getFranchise(trade.fromTeamCode);
              const toF = getFranchise(trade.toTeamCode);
              const isMineOutgoing = myTeamCode === trade.fromTeamCode;
              return (
                <div
                  key={trade.id}
                  className="rounded-xl border border-white/10 bg-[#06080D] p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <span
                        className="rounded px-2 py-0.5 text-white"
                        style={{ backgroundColor: fromF.primaryColor }}
                      >
                        {trade.fromTeamCode}
                      </span>
                      <ArrowLeftRight className="h-3.5 w-3.5 text-slate-500" />
                      <span
                        className="rounded px-2 py-0.5 text-white"
                        style={{ backgroundColor: toF.primaryColor }}
                      >
                        {trade.toTeamCode}
                      </span>
                      <span className="text-slate-400">
                        · {trade.tradeType.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                          trade.status === 'ACCEPTED'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : trade.status === 'PENDING' || trade.status === 'AWAITING_HOST'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-slate-700/60 text-slate-300'
                        }`}
                      >
                        {trade.status.replace(/_/g, ' ')}
                      </span>
                      {isTradingOpen &&
                        isMineOutgoing &&
                        (trade.status === 'PENDING' || trade.status === 'AWAITING_HOST') && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRespond(trade.id, 'CANCEL')}
                            className="rounded border border-white/15 px-2 py-0.5 text-[10px] font-semibold text-slate-300 hover:bg-white/10"
                          >
                            Cancel
                          </button>
                        )}
                    </div>
                  </div>

                  <div className="grid gap-2 text-xs sm:grid-cols-2">
                    <div className="rounded-lg bg-[#0D121F] p-2.5">
                      <div className="text-[10px] font-semibold uppercase text-slate-400">
                        {trade.fromTeamCode} Sends:
                      </div>
                      <div className="mt-1 text-slate-200">
                        {trade.offeredPlayers.map((p) => p.name).join(', ') || 'No players'}
                        {trade.cashFromProposerLakhs > 0 && (
                          <span className="ml-1.5 font-mono font-bold text-[#F4D078]">
                            + {formatLakhs(trade.cashFromProposerLakhs)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#0D121F] p-2.5">
                      <div className="text-[10px] font-semibold uppercase text-slate-400">
                        {trade.toTeamCode} Sends:
                      </div>
                      <div className="mt-1 text-slate-200">
                        {trade.requestedPlayers.map((p) => p.name).join(', ') || 'No players'}
                        {trade.cashFromReceiverLakhs > 0 && (
                          <span className="ml-1.5 font-mono font-bold text-[#F4D078]">
                            + {formatLakhs(trade.cashFromReceiverLakhs)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {trade.message && (
                    <div className="text-xs italic text-slate-400">Note: "{trade.message}"</div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Counter Offer Modal */}
      {counterTarget && myParticipant && counterOpponent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#D9A441]/40 bg-[#0D121F] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#D9A441]">
                  Counter Offer to {counterTarget.fromTeamCode}
                </div>
                <h3 className="font-display text-xl font-bold uppercase text-white">
                  Modify Players or Cash & Send Back
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCounterTarget(null)}
                className="rounded-lg border border-white/15 p-1.5 text-slate-300 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-[#06080D] p-3">
                <div className="mb-2 text-xs font-bold text-emerald-400">
                  You ({myTeamCode}) Offer ({counterOfferedIds.length})
                </div>
                <div className="max-h-52 space-y-1 overflow-y-auto">
                  {myParticipant.squad.map((sp) => {
                    const sel = counterOfferedIds.includes(sp.playerId);
                    return (
                      <button
                        key={sp.playerId}
                        type="button"
                        onClick={() =>
                          togglePlayerId(
                            counterOfferedIds,
                            setCounterOfferedIds,
                            sp.playerId,
                            false,
                          )
                        }
                        className={`flex w-full justify-between rounded border px-2.5 py-1.5 text-xs ${
                          sel
                            ? 'border-emerald-500 bg-emerald-500/20 text-white'
                            : 'border-white/5 text-slate-300'
                        }`}
                      >
                        <span>{sp.name}</span>
                        <span className="font-mono">{formatLakhs(sp.soldPriceLakhs)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#06080D] p-3">
                <div className="mb-2 text-xs font-bold text-[#F4D078]">
                  You Request from {counterOpponent.teamCode} ({counterRequestedIds.length})
                </div>
                <div className="max-h-52 space-y-1 overflow-y-auto">
                  {counterOpponent.squad.map((sp) => {
                    const sel = counterRequestedIds.includes(sp.playerId);
                    return (
                      <button
                        key={sp.playerId}
                        type="button"
                        onClick={() =>
                          togglePlayerId(
                            counterRequestedIds,
                            setCounterRequestedIds,
                            sp.playerId,
                            false,
                          )
                        }
                        className={`flex w-full justify-between rounded border px-2.5 py-1.5 text-xs ${
                          sel
                            ? 'border-[#D9A441] bg-[#D9A441]/20 text-white'
                            : 'border-white/5 text-slate-300'
                        }`}
                      >
                        <span>{sp.name}</span>
                        <span className="font-mono">{formatLakhs(sp.soldPriceLakhs)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {room.rules.allowCashTrades && (
              <div className="grid gap-3 sm:grid-cols-2">
                <select
                  value={counterCashDir}
                  onChange={(e) =>
                    setCounterCashDir(e.target.value as 'NONE' | 'I_PAY' | 'THEY_PAY')
                  }
                  className="rounded-lg border border-white/10 bg-[#06080D] px-3 py-2 text-xs text-white"
                >
                  <option value="NONE">No Cash Adjustment</option>
                  <option value="I_PAY">{myTeamCode} Pays Cash</option>
                  <option value="THEY_PAY">{counterTarget.fromTeamCode} Pays Cash</option>
                </select>
                <input
                  type="number"
                  min={0}
                  step={25}
                  disabled={counterCashDir === 'NONE'}
                  value={counterCashLakhs}
                  onChange={(e) => setCounterCashLakhs(Math.max(0, Number(e.target.value) || 0))}
                  placeholder="Cash in ₹ Lakhs"
                  className="rounded-lg border border-white/10 bg-[#06080D] px-3 py-2 font-mono text-xs text-white disabled:opacity-40"
                />
              </div>
            )}

            <input
              type="text"
              maxLength={280}
              value={counterMessage}
              onChange={(e) => setCounterMessage(e.target.value)}
              placeholder="Counter-offer message..."
              className="w-full rounded-lg border border-white/10 bg-[#06080D] px-3 py-2 text-xs text-white"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCounterTarget(null)}
                className="rounded-lg border border-white/15 px-4 py-2 text-xs font-semibold text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void submitCounterOffer()}
                className="rounded-lg bg-[#D9A441] px-5 py-2 text-xs font-bold uppercase text-[#06080D] hover:bg-[#E7B85B]"
              >
                Send Counter Offer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
