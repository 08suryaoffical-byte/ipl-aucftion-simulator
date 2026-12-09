import { useEffect, useMemo, useState } from 'react';
import { BarChart3, Download, Search, Star, Upload, X } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { PlayerPortrait } from '../components/PlayerPortrait.tsx';
import { PlayerProfileModal } from '../components/PlayerProfileModal.tsx';
import { getVerifiedPlayerStats } from '../data/verifiedPlayerStats.ts';
import { formatLakhsCompact } from '../shared/auctionRules.ts';
import type {
  DetailedPlayerCategory,
  PlayerRecord,
  PlayerRole,
  PlayerSourceType,
  WatchlistEntry,
} from '../shared/types.ts';

function parseCsvText(csvText: string): Record<string, unknown>[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''));

  return lines.slice(1).map((line) => {
    const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const obj: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? '';
    });
    return obj;
  });
}

export function PlayerDatabasePage() {
  const { firebaseUser } = useAuth();
  const [players, setPlayers] = useState<PlayerRecord[]>([]);
  const [watchedIds, setWatchedIds] = useState<Set<number>>(new Set());
  const [summary, setSummary] = useState({ total: 0, indian: 0, overseas: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [originFilter, setOriginFilter] = useState<'ALL' | 'INDIAN' | 'OVERSEAS'>('ALL');
  const [roleFilter, setRoleFilter] = useState<'ALL' | PlayerRole>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | DetailedPlayerCategory>('ALL');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | PlayerSourceType>('ALL');
  const [cappedFilter, setCappedFilter] = useState<'ALL' | 'Capped' | 'Uncapped'>('ALL');
  const [basePriceFilter, setBasePriceFilter] = useState<string>('ALL');

  const [selectedProfile, setSelectedProfile] = useState<PlayerRecord | null>(null);

  const [showImportModal, setShowImportModal] = useState(false);
  const [importText, setImportText] = useState('');
  const [importFormat, setImportFormat] = useState<'CSV' | 'JSON'>('CSV');
  const [importing, setImporting] = useState(false);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  const loadPlayers = async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{
        players: PlayerRecord[];
        summary: { total: number; indian: number; overseas: number };
      }>('/api/players', { requireAuth: false });
      setPlayers(data.players);
      setSummary(data.summary);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load player database.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPlayers();
  }, []);

  useEffect(() => {
    if (!firebaseUser) {
      setWatchedIds(new Set());
      return;
    }
    void apiRequest<{ items: WatchlistEntry[] }>('/api/watchlist')
      .then((res) => setWatchedIds(new Set(res.items.map((i) => i.playerId))))
      .catch(() => {});
  }, [firebaseUser]);

  const toggleWatch = async (playerId: number) => {
    if (!firebaseUser) return;
    const isWatched = watchedIds.has(playerId);
    try {
      if (isWatched) {
        await apiRequest(`/api/watchlist/${playerId}`, { method: 'DELETE' });
        setWatchedIds((prev) => {
          const next = new Set(prev);
          next.delete(playerId);
          return next;
        });
      } else {
        await apiRequest(`/api/watchlist/${playerId}`, { method: 'PUT', body: { note: '' } });
        setWatchedIds((prev) => new Set(prev).add(playerId));
      }
    } catch {
      // ignore transient toggle error
    }
  };

  const basePriceOptions = useMemo(() => {
    const unique = Array.from(new Set(players.map((p) => p.basePriceLakhs))).sort((a, b) => b - a);
    return unique;
  }, [players]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return players.filter((p) => {
      if (originFilter === 'INDIAN' && p.isOverseas) return false;
      if (originFilter === 'OVERSEAS' && !p.isOverseas) return false;
      if (roleFilter !== 'ALL' && p.role !== roleFilter) return false;
      if (categoryFilter !== 'ALL' && p.detailedCategory !== categoryFilter) return false;
      if (sourceFilter !== 'ALL' && p.sourceType !== sourceFilter) return false;
      if (cappedFilter !== 'ALL' && p.cappedStatus !== cappedFilter) return false;
      if (basePriceFilter !== 'ALL' && p.basePriceLakhs !== Number(basePriceFilter)) return false;
      if (q) {
        const hay = `${p.name} ${p.nationality} ${p.role} ${p.detailedCategory} ${p.verificationStatus} ${p.auctionSet} ${p.previousTeam}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [players, search, originFilter, roleFilter, categoryFilter, sourceFilter, cappedFilter, basePriceFilter]);

  const handleExportCsv = () => {
    const headers = [
      'externalCode',
      'name',
      'nationality',
      'role',
      'cappedStatus',
      'battingStyle',
      'bowlingStyle',
      'basePriceLakhs',
      'auctionSet',
      'previousTeam',
    ];
    const rows = filtered.map((p) =>
      [
        p.externalCode,
        p.name,
        p.nationality,
        p.role,
        p.cappedStatus,
        p.battingStyle,
        p.bowlingStyle,
        p.basePriceLakhs,
        p.auctionSet,
        p.previousTeam,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(','),
    );
    const blob = new Blob([[headers.join(','), ...rows].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ipl-2027-player-shortlist.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportSubmit = async () => {
    setImporting(true);
    setImportFeedback(null);
    try {
      const parsed =
        importFormat === 'JSON' ? JSON.parse(importText) : parseCsvText(importText);
      const list = Array.isArray(parsed) ? parsed : parsed?.players;
      if (!Array.isArray(list) || list.length === 0) {
        throw new Error('Provide a valid non-empty CSV or JSON array of players.');
      }
      const res = await apiRequest<{ imported: number; skipped: number }>(
        '/api/admin/players/import',
        {
          method: 'POST',
          body: { players: list },
        },
      );
      setImportFeedback(
        `Successfully imported/updated ${res.imported} players (${res.skipped} skipped).`,
      );
      await loadPlayers();
    } catch (err: unknown) {
      setImportFeedback(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <p className="text-xs font-medium text-[#D9A441] tracking-wide mb-1">
            Verified Shortlist · {summary.total} Total · {summary.indian} Indian · {summary.overseas}{' '}
            Overseas
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-wide">
            IPL 2027 Player Database
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-white/15 text-xs font-semibold text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          {firebaseUser && (
            <button
              type="button"
              onClick={() => {
                setImportFeedback(null);
                setShowImportModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#3B82F6] transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Import CSV / JSON
            </button>
          )}
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search player name, country, auction set, or previous franchise..."
              className="w-full rounded-lg bg-[#06080D] border border-white/15 pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#D9A441] focus:outline-none"
            />
          </div>

          <div className="md:col-span-3 flex items-center bg-[#06080D] p-1 rounded-lg border border-white/10">
            {(['ALL', 'INDIAN', 'OVERSEAS'] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setOriginFilter(opt)}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  originFilter === opt
                    ? 'bg-[#D9A441] text-[#06080D]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {opt === 'ALL' ? 'All' : opt === 'INDIAN' ? 'Indian' : 'Overseas'}
              </button>
            ))}
          </div>

          <div className="md:col-span-2">
            <select
              value={cappedFilter}
              onChange={(e) => setCappedFilter(e.target.value as 'ALL' | 'Capped' | 'Uncapped')}
              className="w-full rounded-lg bg-[#06080D] border border-white/15 px-3 py-2.5 text-xs font-semibold text-white focus:border-[#D9A441] focus:outline-none"
            >
              <option value="ALL">All Status</option>
              <option value="Capped">Capped</option>
              <option value="Uncapped">Uncapped</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={basePriceFilter}
              onChange={(e) => setBasePriceFilter(e.target.value)}
              className="w-full rounded-lg bg-[#06080D] border border-white/15 px-3 py-2.5 text-xs font-semibold text-white focus:border-[#D9A441] focus:outline-none"
            >
              <option value="ALL">All Base Prices</option>
              {basePriceOptions.map((bp) => (
                <option key={bp} value={String(bp)}>
                  {formatLakhsCompact(bp)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                'ALL',
                'Batsman',
                'Fast Bowler',
                'Spin Bowler',
                'All-Rounder',
                'Wicketkeeper',
                'Wicketkeeper-Batsman',
              ] as const
            ).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategoryFilter(cat);
                  setRoleFilter('ALL');
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-[#D9A441] text-[#06080D]'
                    : 'text-slate-400 hover:text-white hover:bg-white/5'
                }`}
              >
                {cat === 'ALL' ? 'All 6 Categories' : cat}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as 'ALL' | PlayerSourceType)}
              className="rounded-lg bg-[#06080D] border border-white/15 px-3 py-1.5 text-xs font-semibold text-white focus:border-[#D9A441] focus:outline-none"
            >
              <option value="ALL">All Verified Sources ({players.length})</option>
              <option value="OFFICIAL_2027_SHORTLIST">Official 2027 Shortlist</option>
              <option value="VERIFIED_2026_IPL">Verified 2026 IPL Players</option>
              <option value="REAL_DOMESTIC_ELIGIBLE">Indian Domestic Eligible</option>
              <option value="REAL_OVERSEAS_ELIGIBLE">Overseas Eligible</option>
            </select>
            <span className="text-xs font-mono-num text-slate-400">
              Showing {filtered.length} of {players.length} real cricketers
            </span>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* Dense Data Table */}
      <div className="rounded-xl bg-[#0B0F17] border border-white/10 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-xs text-slate-400 bg-[#080B12]">
                <th className="py-3 px-4 font-semibold">#</th>
                <th className="py-3 px-4 font-semibold">Player</th>
                <th className="py-3 px-4 font-semibold">Nationality</th>
                <th className="py-3 px-4 font-semibold">Role</th>
                <th className="py-3 px-4 font-semibold">Batting / Bowling Style</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Base Price</th>
                <th className="py-3 px-4 font-semibold text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    Loading IPL 2027 player shortlist...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    No players match your active filters.
                  </td>
                </tr>
              ) : (
                filtered.map((player, index) => {
                  const hasStats = Boolean(getVerifiedPlayerStats(player.name));
                  const isWatched = watchedIds.has(player.id);
                  return (
                    <tr key={player.id} className="hover:bg-white/[0.03] transition-colors">
                      <td className="py-3 px-4 font-mono-num text-xs text-slate-500">
                        {index + 1}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => setSelectedProfile(player)}
                          className="flex items-center gap-3 text-left group cursor-pointer"
                        >
                          <PlayerPortrait player={player} size="sm" />
                          <div>
                            <p className="font-semibold text-white group-hover:text-[#F0C45E] transition-colors">
                              {player.name}
                            </p>
                            <p className="text-xs text-slate-500">
                              {player.externalCode} · {player.auctionSet}
                            </p>
                          </div>
                        </button>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-300">
                        {player.nationality}
                        {player.isOverseas && (
                          <span className="ml-1.5 text-[#3B82F6] font-semibold">OS</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-slate-200">{player.role}</td>
                      <td className="py-3 px-4 text-xs text-slate-400">
                        <span>{player.battingStyle}</span>
                        {player.bowlingStyle && player.bowlingStyle !== 'None' && (
                          <span className="block text-slate-500">{player.bowlingStyle}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-300">{player.cappedStatus}</td>
                      <td className="py-3 px-4 text-right font-mono-num font-semibold text-[#D9A441]">
                        {formatLakhsCompact(player.basePriceLakhs)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedProfile(player)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                              hasStats
                                ? 'bg-[#2563EB]/20 text-blue-200 hover:bg-[#2563EB]/35'
                                : 'bg-white/6 text-slate-300 hover:bg-white/12'
                            }`}
                            title="View player profile & verified stats"
                          >
                            <BarChart3 className="w-3.5 h-3.5" />
                            {hasStats ? 'Stats' : 'Info'}
                          </button>
                          {firebaseUser && (
                            <button
                              type="button"
                              onClick={() => toggleWatch(player.id)}
                              className={`p-1.5 rounded-md cursor-pointer ${
                                isWatched
                                  ? 'bg-[#D9A441]/20 text-[#D9A441]'
                                  : 'bg-white/6 text-slate-400 hover:text-white'
                              }`}
                              title={isWatched ? 'Remove from watchlist' : 'Add to private watchlist'}
                            >
                              <Star className={`w-3.5 h-3.5 ${isWatched ? 'fill-[#D9A441]' : ''}`} />
                            </button>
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
      </div>

      {selectedProfile && (
        <PlayerProfileModal
          player={selectedProfile}
          isWatched={watchedIds.has(selectedProfile.id)}
          onWatchlistChanged={(playerId, watched) => {
            setWatchedIds((prev) => {
              const next = new Set(prev);
              if (watched) next.add(playerId);
              else next.delete(playerId);
              return next;
            });
          }}
          onClose={() => setSelectedProfile(null)}
        />
      )}

      {/* Admin CSV / JSON Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-xl bg-[#0B0F17] border border-white/15 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-white tracking-wide">
                Import Updated Player Database
              </h2>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="p-2 text-slate-400 hover:text-white cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-400">
              Upload or paste updated official IPL shortlist records in CSV or JSON format. Existing
              players with matching <span className="font-mono-num text-slate-200">externalCode</span>{' '}
              will be updated; new players will be added.
            </p>

            <div className="flex items-center gap-2">
              {(['CSV', 'JSON'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setImportFormat(fmt)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    importFormat === fmt
                      ? 'bg-[#D9A441] text-[#06080D]'
                      : 'bg-white/5 text-slate-300'
                  }`}
                >
                  {fmt}
                </button>
              ))}
              <label className="ml-auto text-xs font-semibold text-[#3B82F6] hover:text-blue-400 cursor-pointer">
                Choose File
                <input
                  type="file"
                  accept=".csv,.json,text/csv,application/json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (file.name.endsWith('.json')) setImportFormat('JSON');
                    else setImportFormat('CSV');
                    void file.text().then((txt) => setImportText(txt));
                  }}
                />
              </label>
            </div>

            <textarea
              rows={8}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={
                importFormat === 'CSV'
                  ? 'externalCode,name,nationality,role,cappedStatus,battingStyle,bowlingStyle,basePriceLakhs,auctionSet,previousTeam\nIPL27-283,Shreyas Gopal,India,Bowler,Uncapped,Right-Hand Bat,Right-Arm Legbreak,50,SP1 - Spinners,CSK'
                  : '[{"externalCode":"IPL27-283","name":"Player Name","nationality":"India","role":"Batsman","cappedStatus":"Capped","battingStyle":"Right-Hand Bat","bowlingStyle":"None","basePriceLakhs":200}]'
              }
              className="w-full rounded-lg bg-[#06080D] border border-white/15 p-3 font-mono-num text-xs text-slate-200 focus:border-[#D9A441] focus:outline-none"
            />

            {importFeedback && (
              <div className="rounded-lg bg-white/5 border border-white/15 px-3.5 py-2.5 text-xs text-slate-200">
                {importFeedback}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="px-4 py-2 rounded-lg border border-white/15 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleImportSubmit}
                disabled={importing || !importText.trim()}
                className="px-5 py-2 rounded-lg bg-[#D9A441] text-[#06080D] text-xs font-semibold hover:bg-[#F0C45E] disabled:opacity-50 cursor-pointer"
              >
                {importing ? 'Importing...' : 'Import Players'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
