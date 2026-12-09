import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, Check, Save, Search, Star, Trash2, X } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { PlayerPortrait } from '../components/PlayerPortrait.tsx';
import { PlayerProfileModal } from '../components/PlayerProfileModal.tsx';
import { formatLakhsCompact } from '../shared/auctionRules.ts';
import type {
  PlayerRecord,
  PlayerRole,
  RoomPlayerItem,
  WatchlistEntry,
} from '../shared/types.ts';

interface WatchlistViewProps {
  compact?: boolean;
  roomPool?: RoomPlayerItem[];
  onCloseDrawer?: () => void;
}

export function WatchlistPage({ compact = false, roomPool, onCloseDrawer }: WatchlistViewProps) {
  const [entries, setEntries] = useState<WatchlistEntry[]>([]);
  const [allPlayers, setAllPlayers] = useState<PlayerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [tab, setTab] = useState<'SAVED' | 'DISCOVER'>('SAVED');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | PlayerRole>('ALL');
  const [originFilter, setOriginFilter] = useState<'ALL' | 'INDIAN' | 'OVERSEAS'>('ALL');

  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});
  const [savedNoticeId, setSavedNoticeId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [profilePlayer, setProfilePlayer] = useState<PlayerRecord | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [watchRes, playersRes] = await Promise.all([
        apiRequest<{ items: WatchlistEntry[] }>('/api/watchlist'),
        apiRequest<{ players: PlayerRecord[] }>('/api/players', { requireAuth: false }),
      ]);
      setEntries(watchRes.items);
      setAllPlayers(playersRes.players);
      const drafts: Record<number, string> = {};
      for (const item of watchRes.items) {
        drafts[item.playerId] = item.note;
      }
      setNoteDrafts(drafts);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load private watchlist.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const watchedIds = useMemo(() => new Set(entries.map((e) => e.playerId)), [entries]);

  const poolStatusMap = useMemo(() => {
    const map = new Map<number, RoomPlayerItem>();
    if (roomPool) {
      for (const item of roomPool) {
        map.set(item.player.id, item);
      }
    }
    return map;
  }, [roomPool]);

  const handleSaveEntry = async (player: PlayerRecord, noteText: string) => {
    setBusyId(player.id);
    setError(null);
    try {
      const res = await apiRequest<{ item: WatchlistEntry }>(`/api/watchlist/${player.id}`, {
        method: 'PUT',
        body: { note: noteText },
      });
      setEntries((prev) => {
        const exists = prev.some((e) => e.playerId === player.id);
        if (exists) {
          return prev.map((e) => (e.playerId === player.id ? res.item : e));
        }
        return [res.item, ...prev];
      });
      setNoteDrafts((prev) => ({ ...prev, [player.id]: res.item.note }));
      setSavedNoticeId(player.id);
      window.setTimeout(() => setSavedNoticeId((id) => (id === player.id ? null : id)), 1800);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save watchlist target.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveEntry = async (playerId: number) => {
    setBusyId(playerId);
    setError(null);
    try {
      await apiRequest(`/api/watchlist/${playerId}`, { method: 'DELETE' });
      setEntries((prev) => prev.filter((e) => e.playerId !== playerId));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to remove player from watchlist.');
    } finally {
      setBusyId(null);
    }
  };

  const filterPlayer = (p: PlayerRecord) => {
    if (roleFilter !== 'ALL' && p.role !== roleFilter) return false;
    if (originFilter === 'INDIAN' && p.isOverseas) return false;
    if (originFilter === 'OVERSEAS' && !p.isOverseas) return false;
    const q = search.trim().toLowerCase();
    if (q) {
      const hay = `${p.name} ${p.nationality} ${p.role} ${p.auctionSet} ${p.previousTeam}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  };

  const filteredSaved = useMemo(
    () => entries.filter((e) => filterPlayer(e.player)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [entries, search, roleFilter, originFilter],
  );

  const filteredDiscover = useMemo(
    () => allPlayers.filter(filterPlayer).slice(0, compact ? 40 : 80),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allPlayers, search, roleFilter, originFilter, compact],
  );

  return (
    <div className={compact ? 'space-y-4' : 'max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6'}>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <p className="text-xs font-medium text-[#D9A441] tracking-wide mb-1">
            Private Scouting Board · Visible Only To You
          </p>
          <h1
            className={`font-display font-bold text-white tracking-wide ${
              compact ? 'text-2xl' : 'text-3xl sm:text-4xl'
            }`}
          >
            My Player Watchlist ({entries.length})
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center bg-[#06080D] p-1 rounded-lg border border-white/10">
            <button
              type="button"
              onClick={() => setTab('SAVED')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                tab === 'SAVED' ? 'bg-[#D9A441] text-[#06080D]' : 'text-slate-400 hover:text-white'
              }`}
            >
              Saved Targets ({entries.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('DISCOVER')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                tab === 'DISCOVER'
                  ? 'bg-[#D9A441] text-[#06080D]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Add from 282 Pool
            </button>
          </div>
          {onCloseDrawer && (
            <button
              type="button"
              onClick={onCloseDrawer}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              aria-label="Close watchlist drawer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-5 relative">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search player name, country, or auction set..."
            className="w-full rounded-lg bg-[#06080D] border border-white/15 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-[#D9A441] focus:outline-none"
          />
        </div>
        <div className="md:col-span-4 flex flex-wrap items-center gap-1">
          {(['ALL', 'Batsman', 'Bowler', 'All-Rounder', 'Wicketkeeper'] as const).map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => setRoleFilter(role)}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                roleFilter === role
                  ? 'bg-white/15 text-white'
                  : 'bg-[#06080D] text-slate-400 hover:text-white'
              }`}
            >
              {role === 'ALL' ? 'All Roles' : role}
            </button>
          ))}
        </div>
        <div className="md:col-span-3 flex items-center bg-[#06080D] p-1 rounded-lg border border-white/10">
          {(['ALL', 'INDIAN', 'OVERSEAS'] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setOriginFilter(opt)}
              className={`flex-1 py-1 text-[11px] font-semibold rounded cursor-pointer ${
                originFilter === opt
                  ? 'bg-[#2563EB] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {opt === 'ALL' ? 'All' : opt === 'INDIAN' ? 'Indian' : 'Overseas'}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-4 py-2.5 text-xs text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <p className="py-12 text-center text-sm text-slate-400">Loading your private scouting list...</p>
      ) : tab === 'SAVED' ? (
        filteredSaved.length === 0 ? (
          <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-10 text-center space-y-3">
            <Star className="w-8 h-8 text-[#D9A441] mx-auto" />
            <h2 className="font-display text-2xl font-bold text-white">
              {entries.length === 0 ? 'No Players on Your Watchlist Yet' : 'No Matching Targets'}
            </h2>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              Star your target players from the 282-player shortlist and attach private maximum bid
              limits or scouting notes before the gavel drops.
            </p>
            <button
              type="button"
              onClick={() => setTab('DISCOVER')}
              className="px-5 py-2.5 rounded-lg bg-[#D9A441] text-[#06080D] text-xs font-bold hover:bg-[#F0C45E] cursor-pointer"
            >
              Browse 282 Shortlisted Players
            </button>
          </div>
        ) : (
          <div className={`grid grid-cols-1 ${compact ? '' : 'lg:grid-cols-2'} gap-4`}>
            {filteredSaved.map((entry) => {
              const p = entry.player;
              const roomItem = poolStatusMap.get(p.id);
              const draft = noteDrafts[p.id] ?? entry.note;

              return (
                <div
                  key={entry.id}
                  className="rounded-xl bg-[#0B0F17] border border-white/10 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <PlayerPortrait player={p} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="font-display text-lg font-bold text-white truncate">
                            {p.name}
                          </h3>
                          {roomItem && (
                            <span
                              className={`font-mono-num text-[10px] font-bold ${
                                roomItem.status === 'SOLD'
                                  ? 'text-emerald-400'
                                  : roomItem.status === 'ON_BLOCK'
                                    ? 'text-[#D9A441]'
                                    : roomItem.status === 'UNSOLD'
                                      ? 'text-slate-400'
                                      : 'text-[#3B82F6]'
                              }`}
                            >
                              {roomItem.status === 'SOLD'
                                ? `SOLD (${roomItem.soldToTeamCode} · ${formatLakhsCompact(roomItem.soldPriceLakhs ?? 0)})`
                                : roomItem.status}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400">
                          {p.nationality} · {p.role} · Base {formatLakhsCompact(p.basePriceLakhs)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setProfilePlayer(p)}
                        className="p-1.5 rounded-md bg-white/5 text-slate-300 hover:text-white hover:bg-white/15 cursor-pointer"
                        title="View verified stats profile"
                      >
                        <BarChart3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={busyId === p.id}
                        onClick={() => handleRemoveEntry(p.id)}
                        className="p-1.5 rounded-md bg-white/5 text-slate-400 hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                        title="Remove from watchlist"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Private Scouting Note */}
                  <div className="space-y-2">
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={draft}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                      }
                      placeholder="Private strategy note (e.g. Max bid ₹12 Cr, backup death bowler)..."
                      className="w-full rounded-lg bg-[#06080D] border border-white/12 px-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:border-[#D9A441] focus:outline-none"
                    />
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-500">
                        {savedNoticeId === p.id
                          ? 'Private note saved.'
                          : 'Private to your account only'}
                      </span>
                      <button
                        type="button"
                        disabled={busyId === p.id}
                        onClick={() => handleSaveEntry(p, draft)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/10 text-xs font-semibold text-white hover:bg-[#D9A441] hover:text-[#06080D] transition-colors cursor-pointer"
                      >
                        {savedNoticeId === p.id ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Save className="w-3.5 h-3.5" />
                        )}
                        Save Note
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="rounded-xl bg-[#0B0F17] border border-white/10 divide-y divide-white/8 max-h-[540px] overflow-y-auto">
          {filteredDiscover.map((p) => {
            const isStarred = watchedIds.has(p.id);
            return (
              <div
                key={p.id}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.02]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <PlayerPortrait player={p} size="sm" />
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => setProfilePlayer(p)}
                      className="font-semibold text-sm text-white hover:text-[#F0C45E] truncate block text-left cursor-pointer"
                    >
                      {p.name}
                    </button>
                    <p className="text-xs text-slate-400">
                      {p.nationality} · {p.role} · {p.auctionSet}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono-num text-xs font-semibold text-[#D9A441]">
                    {formatLakhsCompact(p.basePriceLakhs)}
                  </span>
                  <button
                    type="button"
                    disabled={busyId === p.id}
                    onClick={() =>
                      isStarred ? handleRemoveEntry(p.id) : handleSaveEntry(p, '')
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      isStarred
                        ? 'bg-[#D9A441]/20 border border-[#D9A441]/40 text-[#F0C45E]'
                        : 'bg-white/8 text-slate-200 hover:bg-white/15'
                    }`}
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${isStarred ? 'fill-[#D9A441] text-[#D9A441]' : ''}`}
                    />
                    {isStarred ? 'Watching' : 'Watch'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {profilePlayer && (
        <PlayerProfileModal
          player={profilePlayer}
          isWatched={watchedIds.has(profilePlayer.id)}
          onWatchlistChanged={() => {
            void loadData();
          }}
          onClose={() => setProfilePlayer(null)}
        />
      )}
    </div>
  );
}

interface WatchlistDrawerProps {
  roomPool: RoomPlayerItem[];
  onClose: () => void;
}

export function WatchlistDrawer({ roomPool, onClose }: WatchlistDrawerProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Private watchlist drawer"
    >
      <div className="w-full max-w-2xl bg-[#06080D] border-l border-white/15 h-full overflow-y-auto p-6">
        <WatchlistPage compact roomPool={roomPool} onCloseDrawer={onClose} />
      </div>
    </div>
  );
}
