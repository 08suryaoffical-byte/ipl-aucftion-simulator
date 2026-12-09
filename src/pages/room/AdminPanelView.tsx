import { useMemo, useState } from 'react';
import {
  FastForward,
  Flag,
  Gavel,
  Pause,
  Play,
  RotateCcw,
  Search,
  SkipForward,
  Undo2,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { FranchiseCrest } from '../../components/FranchiseCrest.tsx';
import { formatLakhs, formatLakhsCompact } from '../../shared/auctionRules.ts';
import type { RoomSnapshot } from '../../shared/types.ts';
import type { RoomTab } from '../../components/RoomSubNav.tsx';

interface AdminPanelViewProps {
  room: RoomSnapshot;
  isHost: boolean;
  onRoomUpdated: (snap: RoomSnapshot) => void;
  onSelectTab: (tab: RoomTab) => void;
}

export function AdminPanelView({
  room,
  isHost,
  onRoomUpdated,
  onSelectTab,
}: AdminPanelViewProps) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pendingSearch, setPendingSearch] = useState('');
  const [unsoldSearch, setUnsoldSearch] = useState('');
  const [confirmEnd, setConfirmEnd] = useState(false);

  const pendingPlayers = useMemo(() => {
    const q = pendingSearch.trim().toLowerCase();
    return room.playerPool
      .filter((p) => p.status === 'PENDING')
      .filter((p) =>
        q
          ? `${p.player.name} ${p.player.nationality} ${p.player.role} ${p.player.auctionSet}`
              .toLowerCase()
              .includes(q)
          : true,
      );
  }, [room.playerPool, pendingSearch]);

  const unsoldPlayers = useMemo(() => {
    const q = unsoldSearch.trim().toLowerCase();
    return room.playerPool
      .filter((p) => p.status === 'UNSOLD' || p.status === 'SKIPPED')
      .filter((p) =>
        q
          ? `${p.player.name} ${p.player.nationality} ${p.player.role}`
              .toLowerCase()
              .includes(q)
          : true,
      );
  }, [room.playerPool, unsoldSearch]);

  if (!isHost) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-8">
          <h1 className="font-display text-2xl font-bold text-white">
            Host Auctioneer Access Only
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Only the creator of this auction room can control the auction sequence, correct bids,
            undo sales, or end the auction.
          </p>
        </div>
      </div>
    );
  }

  const runAction = async (endpoint: string, successMsg: string, body?: unknown) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ room: RoomSnapshot }>(
        `/api/rooms/${encodeURIComponent(room.code)}/admin/${endpoint}`,
        { method: 'POST', body },
      );
      onRoomUpdated(res.room);
      setFeedback({ type: 'ok', text: successMsg });
      setConfirmEnd(false);
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Auctioneer action failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const franchises = room.participants.filter((p) => Boolean(p.teamCode));

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="text-xs font-medium text-[#D9A441] tracking-wide mb-1">
            Human Auctioneer Console · Server-Validated Controls
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-wide">
            Admin &amp; Auctioneer Panel
          </h1>
        </div>
        <button
          type="button"
          onClick={() => onSelectTab('arena')}
          className="px-4 py-2 rounded-lg bg-[#D9A441] text-[#06080D] text-xs font-semibold hover:bg-[#F0C45E] cursor-pointer whitespace-nowrap shrink-0"
        >
          Back to Live Stage
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-lg px-4 py-3 text-sm border ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Primary Auction Sequence Controls */}
      <section className="rounded-xl bg-[#0B0F17] border border-white/10 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold text-white tracking-wide">
            Live Sequence &amp; Integrity Controls
          </h2>
          <span className="text-xs font-mono-num text-slate-400">
            Status: {room.status} · Round {room.currentRound} · Active Player:{' '}
            {room.currentPlayer ? room.currentPlayer.name : 'None'}
          </span>
        </div>

        <div className="flex flex-wrap gap-3">
          {room.status === 'LOBBY' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => runAction('start', 'Auction started! You can now call Lot #1.')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#D9A441] text-[#06080D] text-xs font-bold hover:bg-[#F0C45E] cursor-pointer"
            >
              <Play className="w-4 h-4" />
              Start Auction
            </button>
          )}

          {room.status === 'LIVE' && !room.currentPlayer && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                void runAction('next-player', 'Next player placed on the auction stage.').then(() =>
                  onSelectTab('arena'),
                );
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#D9A441] text-[#06080D] text-xs font-bold hover:bg-[#F0C45E] cursor-pointer"
            >
              <FastForward className="w-4 h-4" />
              Select Next Sequential Player
            </button>
          )}

          {room.status === 'LIVE' && room.currentPlayer && (
            <button
              type="button"
              disabled={busy}
              onClick={() => runAction('hammer', 'Current lot finalized with gavel.')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-500 cursor-pointer"
            >
              <Gavel className="w-4 h-4" />
              Hammer Current Lot Now
            </button>
          )}

          {room.status === 'LIVE' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => runAction('pause', 'Auction paused. Countdown frozen.')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/10 text-white text-xs font-semibold hover:bg-white/15 cursor-pointer"
            >
              <Pause className="w-4 h-4" />
              Pause Auction
            </button>
          )}

          {room.status === 'PAUSED' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => runAction('resume', 'Auction resumed.')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D9A441] text-[#06080D] text-xs font-bold hover:bg-[#F0C45E] cursor-pointer"
            >
              <Play className="w-4 h-4" />
              Resume Auction
            </button>
          )}

          {room.currentPlayer && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => runAction('skip', 'Current player skipped and cleared from stage.')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/8 text-slate-200 text-xs font-semibold hover:bg-white/15 cursor-pointer"
              >
                <SkipForward className="w-4 h-4" />
                Skip Current Player
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(
                    'correct-bid',
                    'Last accidental bid rolled back and countdown timer reset.',
                  )
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-300 text-xs font-semibold hover:bg-amber-500/25 cursor-pointer"
              >
                <Undo2 className="w-4 h-4" />
                Correct Last Accidental Bid
              </button>
            </>
          )}

          {room.status !== 'COMPLETED' && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(
                    'undo-sale',
                    'Last completed sale undone. Purse refunded and player returned to Pending.',
                  )
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/8 border border-white/15 text-slate-200 text-xs font-semibold hover:bg-white/15 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Undo Last Completed Sale
              </button>

              {!confirmEnd ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmEnd(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-red-500/15 border border-red-500/35 text-red-300 text-xs font-semibold hover:bg-red-500/25 cursor-pointer ml-auto"
                >
                  <Flag className="w-4 h-4" />
                  End Auction
                </button>
              ) : (
                <div className="flex items-center gap-2 ml-auto">
                  <span className="text-xs text-red-300">Finalize auction?</span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      void runAction('end', 'Auction finalized!').then(() =>
                        onSelectTab('results'),
                      );
                    }}
                    className="px-3.5 py-2 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Confirm End
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmEnd(false)}
                    className="px-3 py-2 rounded-lg bg-white/10 text-slate-300 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* Pick Specific Player & Reopen Unsold */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pending Queue Selector */}
        <section className="rounded-xl bg-[#0B0F17] border border-white/10 overflow-hidden flex flex-col">
          <div className="p-4 border-b border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white tracking-wide">
                Call Specific Pending Player ({pendingPlayers.length})
              </h2>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={pendingSearch}
                onChange={(e) => setPendingSearch(e.target.value)}
                placeholder="Search pending pool (e.g. Virat Kohli, Rashid Khan)..."
                className="w-full rounded-lg bg-[#06080D] border border-white/15 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-[#D9A441] focus:outline-none"
              />
            </div>
          </div>

          <div className="divide-y divide-white/8 max-h-80 overflow-y-auto">
            {pendingPlayers.slice(0, 60).map((item) => (
              <div
                key={item.stateId}
                className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-white/[0.02]"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-white truncate">{item.player.name}</p>
                  <p className="text-slate-500 truncate">
                    {item.player.nationality} · {item.player.role} ·{' '}
                    {formatLakhsCompact(item.player.basePriceLakhs)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy || room.status !== 'LIVE' || Boolean(room.currentPlayer)}
                  onClick={() => {
                    void runAction(
                      'next-player',
                      `${item.player.name} is now live on the auction stage!`,
                      { playerId: item.player.id },
                    ).then(() => onSelectTab('arena'));
                  }}
                  className="px-3 py-1.5 rounded-md bg-[#D9A441] text-[#06080D] font-semibold hover:bg-[#F0C45E] disabled:opacity-35 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Put On Block
                </button>
              </div>
            ))}
            {pendingPlayers.length === 0 && (
              <p className="p-6 text-center text-xs text-slate-500">No matching pending players.</p>
            )}
          </div>
        </section>

        {/* Unsold / Skipped Reopen Queue */}
        <section className="rounded-xl bg-[#0B0F17] border border-white/10 overflow-hidden flex flex-col">
          <div className="p-4 border-b border-white/10 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-white tracking-wide">
                Reopen Unsold Players ({unsoldPlayers.length})
              </h2>
              {unsoldPlayers.length > 0 && room.status !== 'COMPLETED' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAction(
                      'reopen-unsold',
                      `All unsold players reopened for Round ${room.currentRound + 1}.`,
                    )
                  }
                  className="px-3 py-1.5 rounded-md bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#3B82F6] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Reopen All (Round {room.currentRound + 1})
                </button>
              )}
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={unsoldSearch}
                onChange={(e) => setUnsoldSearch(e.target.value)}
                placeholder="Search unsold or skipped players..."
                className="w-full rounded-lg bg-[#06080D] border border-white/15 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-[#D9A441] focus:outline-none"
              />
            </div>
          </div>

          <div className="divide-y divide-white/8 max-h-80 overflow-y-auto">
            {unsoldPlayers.map((item) => (
              <div
                key={item.stateId}
                className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-white/[0.02]"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-white truncate">{item.player.name}</p>
                  <p className="text-slate-500 truncate">
                    {item.status} · {item.player.role} ·{' '}
                    {formatLakhsCompact(item.player.basePriceLakhs)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy || room.status === 'COMPLETED'}
                  onClick={() =>
                    runAction(
                      'reopen-unsold',
                      `${item.player.name} returned to Pending queue.`,
                      { playerId: item.player.id },
                    )
                  }
                  className="px-3 py-1.5 rounded-md bg-white/10 text-white font-semibold hover:bg-white/15 disabled:opacity-35 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Reopen
                </button>
              </div>
            ))}
            {unsoldPlayers.length === 0 && (
              <p className="p-6 text-center text-xs text-slate-500">
                No unsold or skipped players yet.
              </p>
            )}
          </div>
        </section>
      </div>

      {/* All Team Purses & Full Bid Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 rounded-xl bg-[#0B0F17] border border-white/10 overflow-hidden">
          <div className="px-4 py-3 border-b border-white/10">
            <h2 className="font-display text-lg font-bold text-white tracking-wide">
              All Team Purses
            </h2>
          </div>
          <div className="divide-y divide-white/8">
            {franchises.map((f) => (
              <div key={f.id} className="px-4 py-3 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2.5">
                  <FranchiseCrest code={f.teamCode!} size="xs" />
                  <div>
                    <p className="font-semibold text-white">{f.teamCode}</p>
                    <p className="text-slate-500">{f.displayName}</p>
                  </div>
                </div>
                <div className="text-right font-mono-num">
                  <p className="font-bold text-[#D9A441]">{formatLakhs(f.remainingPurseLakhs)}</p>
                  <p className="text-slate-500">
                    {f.totalPlayers}/{room.rules.maxSquadSize} · OS {f.overseasCount}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-7 rounded-xl bg-[#0B0F17] border border-white/10 overflow-hidden">
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-white tracking-wide">
              Complete Room Bidding History
            </h2>
            <span className="font-mono-num text-xs text-slate-400">
              Latest {room.recentActivity.length} bids
            </span>
          </div>
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-[#080B12] border-b border-white/10 text-slate-400">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Player</th>
                  <th className="py-2.5 px-4 font-semibold">Franchise</th>
                  <th className="py-2.5 px-4 font-semibold">Human Bidder</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Amount</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {room.recentActivity.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500">
                      No bids have been placed in this room yet.
                    </td>
                  </tr>
                ) : (
                  room.recentActivity.map((b) => (
                    <tr
                      key={b.id}
                      className={b.isCorrected ? 'opacity-45 line-through' : 'hover:bg-white/[0.02]'}
                    >
                      <td className="py-2.5 px-4 font-semibold text-white">{b.playerName}</td>
                      <td className="py-2.5 px-4 font-display font-bold text-slate-200">
                        {b.teamCode}
                      </td>
                      <td className="py-2.5 px-4 text-slate-400">{b.bidderName}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num font-semibold text-[#D9A441]">
                        {formatLakhs(b.amountLakhs)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num text-slate-500">
                        {new Date(b.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
