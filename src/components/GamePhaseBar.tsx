import { CheckCircle2, ChevronRight, Layers, ShieldAlert } from 'lucide-react';
import { GAME_PHASES, resolveCurrentGamePhase } from '../shared/gamePhases.ts';
import type { RoomSnapshot } from '../shared/types.ts';

interface GamePhaseBarProps {
  room: RoomSnapshot;
  isHost: boolean;
  busy?: boolean;
  onEndAuctionToTrading?: () => void;
  onCloseTradingToSquad?: () => void;
  onFinalizeChampionship?: () => void;
}

export function GamePhaseBar({
  room,
  isHost,
  busy = false,
  onEndAuctionToTrading,
  onCloseTradingToSquad,
  onFinalizeChampionship,
}: GamePhaseBarProps) {
  const current = resolveCurrentGamePhase(room);

  return (
    <div className="border-b border-white/10 bg-[#080B13]">
      <div className="mx-auto max-w-7xl px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded bg-[#D9A441]/15 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#F4D078] border border-[#D9A441]/30">
              <Layers className="h-3.5 w-3.5" />
              Phase {current.phaseNumber} of 12
            </span>
            <span className="font-display text-sm font-semibold tracking-wide text-white uppercase">
              {current.title.replace(/^Phase \d+:\s*/, '')}
            </span>
            <span className="hidden text-xs text-slate-400 lg:inline">
              — {current.description}
            </span>
          </div>

          {isHost && (
            <div className="flex items-center gap-2">
              {(room.status === 'LIVE' || room.status === 'PAUSED') && onEndAuctionToTrading && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onEndAuctionToTrading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#D9A441] px-3 py-1.5 text-xs font-bold text-[#06080D] transition hover:bg-[#E7B85B] disabled:opacity-50"
                >
                  End Auction → Open Trading
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}
              {room.status === 'TRADING' && onCloseTradingToSquad && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onCloseTradingToSquad}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-[#06080D] transition hover:bg-emerald-400 disabled:opacity-50"
                >
                  Close Trading → Final Squad Selection
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}
              {room.status === 'SQUAD_SELECTION' && onFinalizeChampionship && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onFinalizeChampionship}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#3B82F6] disabled:opacity-50"
                >
                  Finalize Championship Comparison
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Compact 12-phase horizontal indicator */}
        <div className="mt-2 flex items-center gap-1 overflow-x-auto pb-0.5">
          {GAME_PHASES.map((phase) => {
            const done = phase.phaseNumber < current.phaseNumber;
            const active = phase.phaseNumber === current.phaseNumber;
            return (
              <div
                key={phase.key}
                title={phase.title}
                className={`flex shrink-0 items-center gap-1 rounded px-2 py-0.5 text-[10px] font-medium transition ${
                  active
                    ? 'bg-[#D9A441]/20 text-[#F4D078] border border-[#D9A441]/50'
                    : done
                      ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/20'
                      : 'bg-white/[0.03] text-slate-500 border border-white/5'
                }`}
              >
                {done ? (
                  <CheckCircle2 className="h-2.5 w-2.5 text-emerald-400" />
                ) : (
                  <span className="font-mono text-[9px]">{phase.phaseNumber}</span>
                )}
                <span>{phase.shortTitle}</span>
              </div>
            );
          })}
        </div>

        {room.status === 'TRADING' && (
          <div className="mt-2 flex items-center gap-2 rounded-lg border border-[#D9A441]/30 bg-[#D9A441]/10 px-3 py-1.5 text-xs text-[#F4D078]">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            <span>
              <strong>THE AUCTION IS COMPLETE!</strong> Now enter the{' '}
              <strong>Player Trading Window</strong> — human-to-human franchise deals only.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
