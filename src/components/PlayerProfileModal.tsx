import { useEffect, useState } from 'react';
import { Award, Shield, Star, X } from 'lucide-react';
import { PlayerPortrait } from './PlayerPortrait.tsx';
import { getVerifiedPlayerStats } from '../data/verifiedPlayerStats.ts';
import { formatLakhsCompact } from '../shared/auctionRules.ts';
import { apiRequest } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import type { PlayerRecord } from '../shared/types.ts';

interface PlayerProfileModalProps {
  player: PlayerRecord;
  onClose: () => void;
  isWatched?: boolean;
  onWatchlistChanged?: (playerId: number, watched: boolean) => void;
}

export function PlayerProfileModal({
  player,
  onClose,
  isWatched: initialWatched,
  onWatchlistChanged,
}: PlayerProfileModalProps) {
  const { firebaseUser } = useAuth();
  const stats = getVerifiedPlayerStats(player.name);
  const [watched, setWatched] = useState(Boolean(initialWatched));
  const [savingWatch, setSavingWatch] = useState(false);

  useEffect(() => {
    setWatched(Boolean(initialWatched));
  }, [initialWatched, player.id]);

  const handleToggleWatch = async () => {
    if (!firebaseUser) return;
    setSavingWatch(true);
    try {
      if (watched) {
        await apiRequest(`/api/watchlist/${player.id}`, { method: 'DELETE' });
        setWatched(false);
        onWatchlistChanged?.(player.id, false);
      } else {
        await apiRequest(`/api/watchlist/${player.id}`, { method: 'PUT', body: { note: '' } });
        setWatched(true);
        onWatchlistChanged?.(player.id, true);
      }
    } catch {
      // Ignore transient errors cleanly
    } finally {
      setSavingWatch(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`${player.name} profile`}
    >
      <div className="w-full max-w-2xl rounded-xl bg-[#0B0F17] border border-white/15 overflow-hidden shadow-2xl my-auto">
        {/* Header Band */}
        <div className="p-6 bg-gradient-to-r from-[#0E1420] via-[#0B0F17] to-[#0E1420] border-b border-white/10 flex items-start justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <PlayerPortrait player={player} size="md" />
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#D9A441]">
                {player.externalCode} · {player.auctionSet} · {player.cappedStatus}
              </p>
              <h2 className="mt-1 font-display text-3xl font-bold text-white tracking-wide truncate">
                {player.name}
              </h2>
              <p className="mt-1 text-sm text-slate-300">
                {player.nationality}
                {player.isOverseas ? ' · Overseas' : ' · Indian'} · {player.role}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            aria-label="Close player profile"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Verified Core Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-lg bg-[#06080D] border border-white/10 p-3">
              <span className="block text-[11px] text-slate-400">Base Price</span>
              <span className="font-mono-num text-lg font-bold text-[#D9A441]">
                {formatLakhsCompact(player.basePriceLakhs)}
              </span>
            </div>
            <div className="rounded-lg bg-[#06080D] border border-white/10 p-3">
              <span className="block text-[11px] text-slate-400">Batting Style</span>
              <span className="text-xs font-semibold text-white">{player.battingStyle}</span>
            </div>
            <div className="rounded-lg bg-[#06080D] border border-white/10 p-3">
              <span className="block text-[11px] text-slate-400">Bowling Style</span>
              <span className="text-xs font-semibold text-white">
                {player.bowlingStyle && player.bowlingStyle !== 'None'
                  ? player.bowlingStyle
                  : 'Does not bowl'}
              </span>
            </div>
            <div className="rounded-lg bg-[#06080D] border border-white/10 p-3">
              <span className="block text-[11px] text-slate-400">Last Franchise</span>
              <span className="text-xs font-semibold text-white">
                {player.previousTeam !== '—' ? player.previousTeam : 'Uncapped / New Entry'}
              </span>
            </div>
          </div>

          {/* Verified IPL Career Statistics */}
          {stats ? (
            <div className="rounded-xl bg-[#06080D] border border-white/12 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#D9A441]" />
                  <h3 className="font-display text-lg font-bold text-white tracking-wide">
                    Verified IPL Career Statistics
                  </h3>
                </div>
                <span className="text-[11px] font-medium text-[#3B82F6]">
                  {stats.seasonScope}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <span className="block text-[11px] text-slate-400">Age (2027)</span>
                  <span className="font-mono-num text-xl font-bold text-white">{stats.age2027}</span>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-400">IPL Debut</span>
                  <span className="font-mono-num text-xl font-bold text-white">{stats.iplDebut}</span>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-400">IPL Matches</span>
                  <span className="font-mono-num text-xl font-bold text-[#F0C45E]">
                    {stats.matches}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-400">Runs</span>
                  <span className="font-mono-num text-xl font-bold text-white">
                    {stats.runs !== null ? stats.runs.toLocaleString() : '—'}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-400">Batting Average</span>
                  <span className="font-mono-num text-xl font-bold text-white">
                    {stats.battingAverage !== null ? stats.battingAverage.toFixed(2) : '—'}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-400">Strike Rate</span>
                  <span className="font-mono-num text-xl font-bold text-white">
                    {stats.strikeRate !== null ? stats.strikeRate.toFixed(2) : '—'}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-400">Wickets</span>
                  <span className="font-mono-num text-xl font-bold text-white">
                    {stats.wickets !== null ? stats.wickets : '—'}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-400">Bowling Economy</span>
                  <span className="font-mono-num text-xl font-bold text-white">
                    {stats.economy !== null ? stats.economy.toFixed(2) : '—'}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-400">Previous IPL Franchises</span>
                <span className="font-semibold text-white">
                  {stats.previousFranchises.join(' · ')}
                </span>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-[#06080D] border border-white/10 p-5 flex items-start gap-3">
              <Shield className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">
                  No Verified Historical IPL Career Record Attached
                </p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  To guarantee 100% data integrity, this arena never invents or estimates player
                  statistics. Official IPL 2027 shortlist metadata (nationality, primary role,
                  batting/bowling styles, and base price) is shown above.
                </p>
              </div>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
            {firebaseUser ? (
              <button
                type="button"
                disabled={savingWatch}
                onClick={handleToggleWatch}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  watched
                    ? 'bg-[#D9A441]/20 border border-[#D9A441]/50 text-[#F0C45E]'
                    : 'bg-white/8 border border-white/15 text-slate-200 hover:bg-white/15'
                }`}
              >
                <Star className={`w-4 h-4 ${watched ? 'fill-[#D9A441] text-[#D9A441]' : ''}`} />
                {watched ? 'Saved in My Private Watchlist' : 'Add to Private Watchlist'}
              </button>
            ) : (
              <span className="text-xs text-slate-500">Sign in to save players to your private watchlist.</span>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-lg bg-white/10 text-white text-xs font-semibold hover:bg-white/15 cursor-pointer"
            >
              Close Profile
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
