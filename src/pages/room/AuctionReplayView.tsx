import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  History,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { FranchiseCrest } from '../../components/FranchiseCrest.tsx';
import { FRANCHISE_MAP } from '../../shared/franchises.ts';
import { formatLakhs } from '../../shared/auctionRules.ts';
import type { AuctionEventEntry, RoomSnapshot } from '../../shared/types.ts';

interface AuctionReplayViewProps {
  room: RoomSnapshot;
}

export function AuctionReplayView({ room }: AuctionReplayViewProps) {
  const [events, setEvents] = useState<AuctionEventEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 2 | 4>(1);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<{ events: AuctionEventEntry[] }>(
      `/api/rooms/${encodeURIComponent(room.code)}/replay`,
    )
      .then((res) => {
        if (!active) return;
        setEvents(res.events);
        setCursor(res.events.length > 0 ? res.events.length - 1 : 0);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load auction replay.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [room.code]);

  // Playback timer
  useEffect(() => {
    if (!playing || events.length === 0) return;
    if (cursor >= events.length - 1) {
      setPlaying(false);
      return;
    }
    const intervalMs = Math.round(1400 / speed);
    const id = window.setInterval(() => {
      setCursor((prev) => {
        if (prev >= events.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [playing, speed, cursor, events.length]);

  const activeEvent = events[cursor] ?? null;

  const salesCountUpToCursor = useMemo(() => {
    let sold = 0;
    let bids = 0;
    for (let i = 0; i <= cursor && i < events.length; i++) {
      if (events[i].eventType === 'PLAYER_SOLD') sold++;
      if (events[i].eventType === 'BID_PLACED') bids++;
    }
    return { sold, bids };
  }, [events, cursor]);

  const handleTogglePlay = () => {
    if (events.length === 0) return;
    if (!playing && cursor >= events.length - 1) {
      setCursor(0);
    }
    setPlaying((p) => !p);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="border-b border-white/10 pb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#D9A441] tracking-wide mb-1">
            Persisted PostgreSQL Event Ledger · Chronological Replay
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-wide">
            Auction History &amp; Replay
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Step through every player presentation, human bid war, Going Once / Going Twice callout,
            and final hammer strike recorded in {room.name}.
          </p>
        </div>
        <div className="font-mono-num text-xs text-slate-400">
          {events.length} total recorded events
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-12 text-center text-slate-400">
          Loading chronological auction timeline...
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-12 text-center space-y-3">
          <History className="w-9 h-9 text-slate-500 mx-auto" />
          <h2 className="font-display text-2xl font-bold text-white">No Auction Events Yet</h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            As soon as the host starts the auction and presents players, every bid and gavel strike
            will be recorded here for instant replay.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Replay Stage & Playback Controls */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-xl bg-[#0B0F17] border border-white/12 p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3 text-xs">
                <span className="font-mono-num font-bold text-[#D9A441]">
                  EVENT {cursor + 1} / {events.length} · ROUND {activeEvent?.roundNumber ?? 1}
                  {activeEvent?.lotNumber ? ` · LOT #${activeEvent.lotNumber}` : ''}
                </span>
                <span className="font-mono-num text-slate-400">
                  {activeEvent
                    ? new Date(activeEvent.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })
                    : ''}
                </span>
              </div>

              {activeEvent && (
                <div className="space-y-5 py-2">
                  <div className="flex items-center gap-3">
                    {activeEvent.teamCode && (
                      <FranchiseCrest code={activeEvent.teamCode} size="lg" />
                    )}
                    <div>
                      <p className="text-xs font-semibold text-[#3B82F6] tracking-wide">
                        {activeEvent.eventType.replace(/_/g, ' ')}
                      </p>
                      <h2 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-wide">
                        {activeEvent.playerName || room.name}
                      </h2>
                    </div>
                  </div>

                  <p className="text-lg font-medium text-slate-100 leading-relaxed">
                    {activeEvent.commentary}
                  </p>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4 border-t border-white/10">
                    <div>
                      <span className="block text-[11px] text-slate-400">Franchise</span>
                      <span className="font-display text-lg font-bold text-white">
                        {activeEvent.teamCode
                          ? FRANCHISE_MAP[activeEvent.teamCode].name
                          : 'Auction Desk'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-slate-400">Bid / Sale Value</span>
                      <span className="font-mono-num text-xl font-bold text-[#F0C45E]">
                        {activeEvent.amountLakhs ? formatLakhs(activeEvent.amountLakhs) : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-slate-400">Cumulative Progress</span>
                      <span className="font-mono-num text-sm font-semibold text-slate-200">
                        {salesCountUpToCursor.bids} Bids · {salesCountUpToCursor.sold} Sold
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Timeline Scrubber */}
              <div className="space-y-2 pt-3 border-t border-white/10">
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, events.length - 1)}
                  value={cursor}
                  onChange={(e) => {
                    setPlaying(false);
                    setCursor(Number(e.target.value));
                  }}
                  aria-label="Replay timeline position"
                  className="w-full accent-[#D9A441] cursor-pointer"
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPlaying(false);
                        setCursor(0);
                      }}
                      className="p-2 rounded-lg bg-white/8 text-slate-200 hover:bg-white/15 cursor-pointer"
                      title="Jump to start"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPlaying(false);
                        setCursor((c) => Math.max(0, c - 1));
                      }}
                      disabled={cursor === 0}
                      className="p-2 rounded-lg bg-white/8 text-slate-200 hover:bg-white/15 disabled:opacity-35 cursor-pointer"
                      title="Previous event"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleTogglePlay}
                      className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#D9A441] text-[#06080D] text-xs font-bold hover:bg-[#F0C45E] cursor-pointer"
                    >
                      {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      {playing ? 'Pause Replay' : 'Play Replay'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPlaying(false);
                        setCursor((c) => Math.min(events.length - 1, c + 1));
                      }}
                      disabled={cursor >= events.length - 1}
                      className="p-2 rounded-lg bg-white/8 text-slate-200 hover:bg-white/15 disabled:opacity-35 cursor-pointer"
                      title="Next event"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPlaying(false);
                        setCursor(events.length - 1);
                      }}
                      className="p-2 rounded-lg bg-white/8 text-slate-200 hover:bg-white/15 cursor-pointer"
                      title="Jump to latest"
                    >
                      <SkipForward className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1 bg-[#06080D] p-1 rounded-lg border border-white/10">
                    {([1, 2, 4] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSpeed(s)}
                        className={`px-2.5 py-1 rounded text-xs font-mono-num font-bold cursor-pointer ${
                          speed === s
                            ? 'bg-[#2563EB] text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {s}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Chronological Event Feed */}
          <div className="lg:col-span-5 rounded-xl bg-[#0B0F17] border border-white/10 overflow-hidden">
            <div className="px-4 py-3 border-b border-white/10 bg-[#080B12] flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white tracking-wide">
                Complete Event Timeline
              </h3>
              <span className="text-xs text-slate-400">Click any event to jump</span>
            </div>
            <div className="divide-y divide-white/8 max-h-[520px] overflow-y-auto">
              {events.map((ev, idx) => {
                const isSelected = idx === cursor;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setCursor(idx);
                    }}
                    className={`w-full text-left px-4 py-3 flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#D9A441]/15' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs text-slate-100 leading-snug">{ev.commentary}</p>
                      <p className="text-[10px] font-mono-num text-slate-500">
                        #{idx + 1} · R{ev.roundNumber} ·{' '}
                        {new Date(ev.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </p>
                    </div>
                    {ev.amountLakhs && (
                      <span className="font-mono-num text-xs font-semibold text-[#D9A441] shrink-0">
                        {formatLakhs(ev.amountLakhs)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
