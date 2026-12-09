import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronsUp,
  Eye,
  FastForward,
  ListOrdered,
  Play,
  Search,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { PlayerPortrait } from '../../components/PlayerPortrait.tsx';
import { PlayerProfileModal } from '../../components/PlayerProfileModal.tsx';
import { formatLakhs } from '../../shared/auctionRules.ts';
import { getFranchise } from '../../shared/franchises.ts';
import type {
  DetailedPlayerCategory,
  PlayerRecord,
  PlayerRole,
  PlayerSourceType,
  RoomPlayerItem,
  RoomSnapshot,
} from '../../shared/types.ts';

interface UpcomingQueueViewProps {
  room: RoomSnapshot;
  isHost: boolean;
  onRoomUpdated: (snap: RoomSnapshot) => void;
}

type QueueTab = 'CURRENT' | 'UPCOMING' | 'SOLD' | 'UNSOLD' | 'ALL';

export function UpcomingQueueView({ room, isHost, onRoomUpdated }: UpcomingQueueViewProps) {
  const [activeTab, setActiveTab] = useState<QueueTab>('UPCOMING');
  const [previewCount, setPreviewCount] = useState<5 | 10>(5);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | PlayerRole>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | DetailedPlayerCategory>('ALL');
  const [originFilter, setOriginFilter] = useState<'ALL' | 'INDIAN' | 'OVERSEAS'>('ALL');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | PlayerSourceType>('ALL');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [profilePlayer, setProfilePlayer] = useState<PlayerRecord | null>(null);

  const upcomingPlayers = useMemo(
    () =>
      room.playerPool
        .filter((item) => item.status === 'PENDING')
        .sort((a, b) => a.lotOrder - b.lotOrder),
    [room.playerPool],
  );

  const soldPlayers = useMemo(
    () => room.playerPool.filter((item) => item.status === 'SOLD'),
    [room.playerPool],
  );

  const unsoldPlayers = useMemo(
    () =>
      room.playerPool.filter((item) => item.status === 'UNSOLD' || item.status === 'SKIPPED'),
    [room.playerPool],
  );

  const currentItem = useMemo(
    () =>
      room.currentPlayer
        ? room.playerPool.find((i) => i.player.id === room.currentPlayer?.id) ?? null
        : null,
    [room.playerPool, room.currentPlayer],
  );

  const filteredList = useMemo(() => {
    let base: RoomPlayerItem[] = [];
    if (activeTab === 'CURRENT') base = currentItem ? [currentItem] : [];
    else if (activeTab === 'UPCOMING') base = upcomingPlayers;
    else if (activeTab === 'SOLD') base = soldPlayers;
    else if (activeTab === 'UNSOLD') base = unsoldPlayers;
    else base = room.playerPool;

    const q = search.trim().toLowerCase();
    return base.filter((item) => {
      const p = item.player;
      if (q) {
        const hay =
          `${p.name} ${p.nationality} ${p.role} ${p.detailedCategory} ${p.auctionSet} ${p.previousTeam}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (roleFilter !== 'ALL' && p.role !== roleFilter) return false;
      if (categoryFilter !== 'ALL' && p.detailedCategory !== categoryFilter) return false;
      if (originFilter === 'INDIAN' && p.isOverseas) return false;
      if (originFilter === 'OVERSEAS' && !p.isOverseas) return false;
      if (sourceFilter !== 'ALL' && p.sourceType !== sourceFilter) return false;
      return true;
    });
  }, [
    activeTab,
    currentItem,
    upcomingPlayers,
    soldPlayers,
    unsoldPlayers,
    room.playerPool,
    search,
    roleFilter,
    categoryFilter,
    originFilter,
    sourceFilter,
  ]);

  const reorderPlayer = async (
    playerId: number,
    payload: { direction?: 'UP' | 'DOWN' | 'TOP' | 'BOTTOM'; targetPosition?: number },
  ) => {
    setBusyId(playerId);
    setError(null);
    try {
      const res = await apiRequest<{ room: RoomSnapshot }>(
        `/api/rooms/${encodeURIComponent(room.code)}/queue/reorder`,
        {
          method: 'POST',
          body: { playerId, ...payload },
        },
      );
      onRoomUpdated(res.room);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to reorder queue.');
    } finally {
      setBusyId(null);
    }
  };

  const skipUpcoming = async (playerId: number) => {
    setBusyId(playerId);
    setError(null);
    try {
      const res = await apiRequest<{ room: RoomSnapshot }>(
        `/api/rooms/${encodeURIComponent(room.code)}/queue/skip`,
        {
          method: 'POST',
          body: { playerId },
        },
      );
      onRoomUpdated(res.room);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to skip player.');
    } finally {
      setBusyId(null);
    }
  };

  const bringOnBlock = async (playerId: number) => {
    setBusyId(playerId);
    setError(null);
    try {
      const res = await apiRequest<{ room: RoomSnapshot }>(
        `/api/rooms/${encodeURIComponent(room.code)}/admin/next-player`,
        {
          method: 'POST',
          body: { playerId },
        },
      );
      onRoomUpdated(res.room);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to put player on block.');
    } finally {
      setBusyId(null);
    }
  };

  const canBringOnBlock =
    isHost && (room.status === 'LIVE' || room.status === 'PAUSED') && !room.currentPlayer;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      {/* Live Up-Next Spotlight (Visible to Everyone) */}
      <section className="rounded-xl border border-white/10 bg-[#0D121F] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#D9A441]">
              <ListOrdered className="h-4 w-4" />
              Synchronized Live Player Queue — Visible to All Franchises
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold uppercase tracking-wide text-white">
              Up Next in the Auction ({upcomingPlayers.length} Remaining)
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400">Spotlight:</span>
            <button
              type="button"
              onClick={() => setPreviewCount(5)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                previewCount === 5
                  ? 'bg-[#D9A441] text-[#06080D]'
                  : 'border border-white/10 bg-[#06080D] text-slate-300 hover:bg-white/5'
              }`}
            >
              Next 5
            </button>
            <button
              type="button"
              onClick={() => setPreviewCount(10)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                previewCount === 10
                  ? 'bg-[#D9A441] text-[#06080D]'
                  : 'border border-white/10 bg-[#06080D] text-slate-300 hover:bg-white/5'
              }`}
            >
              Next 10
            </button>
          </div>
        </div>

        {upcomingPlayers.length === 0 ? (
          <p className="mt-4 text-sm text-slate-400">
            No pending players remaining in this round.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {upcomingPlayers.slice(0, previewCount).map((item, idx) => (
              <div
                key={item.stateId}
                className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#06080D] p-3.5 transition hover:border-[#D9A441]/40"
              >
                <div className="flex items-start gap-3">
                  <PlayerPortrait player={item.player} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-[10px] font-bold text-[#D9A441]">
                        #{idx + 1} NEXT
                      </span>
                      <span className="font-mono text-xs font-semibold text-white">
                        {formatLakhs(item.player.basePriceLakhs)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setProfilePlayer(item.player)}
                      className="mt-0.5 block truncate text-left text-sm font-bold text-white hover:text-[#F4D078]"
                    >
                      {item.player.name}
                    </button>
                    <p className="truncate text-[11px] text-slate-400">
                      {item.player.detailedCategory} · {item.player.nationality}
                    </p>
                  </div>
                </div>

                {canBringOnBlock && (
                  <button
                    type="button"
                    disabled={busyId === item.player.id}
                    onClick={() => void bringOnBlock(item.player.id)}
                    className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#2563EB]/20 py-1.5 text-[11px] font-semibold text-blue-300 border border-[#2563EB]/40 hover:bg-[#2563EB]/30"
                  >
                    <Play className="h-3 w-3" />
                    Put On Block
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* 5 Separate Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
        {(
          [
            { id: 'CURRENT', label: `Current Player (${currentItem ? 1 : 0})` },
            { id: 'UPCOMING', label: `Upcoming Players (${upcomingPlayers.length})` },
            { id: 'SOLD', label: `Sold Players (${soldPlayers.length})` },
            { id: 'UNSOLD', label: `Unsold Players (${unsoldPlayers.length})` },
            { id: 'ALL', label: `All Players (${room.playerPool.length})` },
          ] as Array<{ id: QueueTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-bold uppercase tracking-wider transition ${
              activeTab === tab.id
                ? 'bg-[#D9A441] text-[#06080D]'
                : 'border border-white/10 bg-[#0D121F] text-slate-300 hover:bg-white/5'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search & Filters */}
      <div className="grid gap-3 rounded-xl border border-white/10 bg-[#0D121F] p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search player, country, set, or franchise..."
            className="w-full rounded-lg border border-white/10 bg-[#06080D] py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | DetailedPlayerCategory)}
          className="rounded-lg border border-white/10 bg-[#06080D] px-3 py-2 text-xs text-white"
        >
          <option value="ALL">All 6 Categories</option>
          <option value="Batsman">Batsman</option>
          <option value="Fast Bowler">Fast Bowler</option>
          <option value="Spin Bowler">Spin Bowler</option>
          <option value="All-Rounder">All-Rounder</option>
          <option value="Wicketkeeper">Wicketkeeper</option>
          <option value="Wicketkeeper-Batsman">Wicketkeeper-Batsman</option>
        </select>

        <select
          value={originFilter}
          onChange={(e) => setOriginFilter(e.target.value as 'ALL' | 'INDIAN' | 'OVERSEAS')}
          className="rounded-lg border border-white/10 bg-[#06080D] px-3 py-2 text-xs text-white"
        >
          <option value="ALL">Indian & Overseas</option>
          <option value="INDIAN">Indian Players</option>
          <option value="OVERSEAS">Overseas Players</option>
        </select>

        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value as 'ALL' | PlayerSourceType)}
          className="rounded-lg border border-white/10 bg-[#06080D] px-3 py-2 text-xs text-white"
        >
          <option value="ALL">All Verified Sources</option>
          <option value="OFFICIAL_2027_SHORTLIST">Official 2027 Shortlist</option>
          <option value="VERIFIED_2026_IPL">Verified 2026 IPL</option>
          <option value="REAL_DOMESTIC_ELIGIBLE">Indian Domestic Eligible</option>
          <option value="REAL_OVERSEAS_ELIGIBLE">Overseas Eligible</option>
        </select>
      </div>

      {/* Complete Queue Table */}
      <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0D121F]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/10 bg-[#080B13] text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Player</th>
                <th className="px-4 py-3">Category & Source</th>
                <th className="px-4 py-3">Base Price</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    No players match the current tab and filter criteria.
                  </td>
                </tr>
              ) : (
                filteredList.slice(0, 200).map((item) => {
                  const p = item.player;
                  const pendingRank =
                    item.status === 'PENDING'
                      ? upcomingPlayers.findIndex((u) => u.stateId === item.stateId) + 1
                      : null;
                  const soldFranchise = item.soldToTeamCode
                    ? getFranchise(item.soldToTeamCode)
                    : null;

                  return (
                    <tr key={item.stateId} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3 font-mono text-xs text-slate-400">
                        {pendingRank ? `#${pendingRank}` : `Lot ${item.lotOrder}`}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <PlayerPortrait player={p} size="sm" />
                          <div>
                            <button
                              type="button"
                              onClick={() => setProfilePlayer(p)}
                              className="font-semibold text-white hover:text-[#F4D078]"
                            >
                              {p.name}
                            </button>
                            <div className="text-xs text-slate-400">
                              {p.nationality} · {p.cappedStatus} · {p.auctionSet}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-xs font-semibold text-slate-200">
                          {p.detailedCategory}
                        </div>
                        <div className="text-[11px] text-slate-400">{p.verificationStatus}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-white">
                        {formatLakhs(p.basePriceLakhs)}
                      </td>
                      <td className="px-4 py-3">
                        {item.status === 'SOLD' && soldFranchise ? (
                          <div className="flex items-center gap-2">
                            <span
                              className="rounded px-2 py-0.5 text-[11px] font-bold text-white"
                              style={{ backgroundColor: soldFranchise.primaryColor }}
                            >
                              {soldFranchise.code}
                            </span>
                            <span className="font-mono text-xs font-bold text-emerald-400">
                              {item.soldPriceLakhs ? formatLakhs(item.soldPriceLakhs) : '—'}
                            </span>
                          </div>
                        ) : item.status === 'ON_BLOCK' ? (
                          <span className="inline-flex items-center gap-1 rounded bg-[#D9A441]/20 px-2 py-0.5 text-[11px] font-bold text-[#F4D078]">
                            <Sparkles className="h-3 w-3" />
                            LIVE ON BLOCK
                          </span>
                        ) : item.status === 'PENDING' ? (
                          <span className="rounded bg-blue-500/15 px-2 py-0.5 text-[11px] font-semibold text-blue-300">
                            UPCOMING
                          </span>
                        ) : (
                          <span className="rounded bg-slate-700/60 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                            {item.status}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setProfilePlayer(p)}
                            title="View Verified Profile"
                            className="rounded-lg border border-white/10 p-1.5 text-slate-300 hover:bg-white/10"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>

                          {isHost && item.status === 'PENDING' && (
                            <>
                              <button
                                type="button"
                                disabled={busyId === p.id || pendingRank === 1}
                                onClick={() => void reorderPlayer(p.id, { direction: 'TOP' })}
                                title="Move to #1 Next"
                                className="rounded-lg border border-white/10 p-1.5 text-[#D9A441] hover:bg-white/10 disabled:opacity-40"
                              >
                                <ChevronsUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={busyId === p.id || pendingRank === 1}
                                onClick={() => void reorderPlayer(p.id, { direction: 'UP' })}
                                title="Move Up"
                                className="rounded-lg border border-white/10 p-1.5 text-slate-300 hover:bg-white/10 disabled:opacity-40"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={busyId === p.id || pendingRank === upcomingPlayers.length}
                                onClick={() => void reorderPlayer(p.id, { direction: 'DOWN' })}
                                title="Move Down"
                                className="rounded-lg border border-white/10 p-1.5 text-slate-300 hover:bg-white/10 disabled:opacity-40"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={busyId === p.id}
                                onClick={() => void skipUpcoming(p.id)}
                                title="Skip Player"
                                className="rounded-lg border border-rose-500/30 p-1.5 text-rose-300 hover:bg-rose-500/15 disabled:opacity-40"
                              >
                                <FastForward className="h-3.5 w-3.5" />
                              </button>
                              {canBringOnBlock && (
                                <button
                                  type="button"
                                  disabled={busyId === p.id}
                                  onClick={() => void bringOnBlock(p.id)}
                                  className="rounded-lg bg-[#2563EB] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#3B82F6] disabled:opacity-40"
                                >
                                  Select
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {filteredList.length > 200 && (
          <div className="border-t border-white/10 px-4 py-2.5 text-center text-xs text-slate-400">
            Showing first 200 of {filteredList.length} matching players — refine search or filters to narrow down.
          </div>
        )}
      </div>

      {profilePlayer && (
        <PlayerProfileModal player={profilePlayer} onClose={() => setProfilePlayer(null)} />
      )}
    </div>
  );
}
