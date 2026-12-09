import { useState } from 'react';
import { apiRequest } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { IPL_FRANCHISES, type TeamCode } from '../shared/franchises.ts';
import { FranchiseCrest } from '../components/FranchiseCrest.tsx';
import type {
  DetailedPlayerCategory,
  IncrementMode,
  PlayerRole,
  RoomSnapshot,
  SelectionOrderMode,
  TeamAssignmentMode,
} from '../shared/types.ts';

interface CreateRoomPageProps {
  navigate: (path: string) => void;
}

const ALL_ROLES: PlayerRole[] = ['Batsman', 'Bowler', 'All-Rounder', 'Wicketkeeper'];
const ALL_CATEGORIES: DetailedPlayerCategory[] = [
  'Batsman',
  'Fast Bowler',
  'Spin Bowler',
  'All-Rounder',
  'Wicketkeeper',
  'Wicketkeeper-Batsman',
];

export function CreateRoomPage({ navigate }: CreateRoomPageProps) {
  const { profile } = useAuth();
  const [name, setName] = useState('IPL 2027 Mega Auction');
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [hostTeamCode, setHostTeamCode] = useState<TeamCode | null>('CSK');
  const [teamAssignmentMode, setTeamAssignmentMode] = useState<TeamAssignmentMode>('SELF_SELECT');

  const [startingPurseCr, setStartingPurseCr] = useState(125);
  const [maxSquadSize, setMaxSquadSize] = useState(25);
  const [minSquadSize, setMinSquadSize] = useState(18);
  const [maxOverseas, setMaxOverseas] = useState(8);
  const [minIndian, setMinIndian] = useState(12);
  const [countdownSeconds, setCountdownSeconds] = useState(15);
  const [incrementMode, setIncrementMode] = useState<IncrementMode>('SLAB');
  const [fixedIncrementLakhs, setFixedIncrementLakhs] = useState(25);
  const [minBasePriceLakhs, setMinBasePriceLakhs] = useState(20);
  const [selectionOrderMode, setSelectionOrderMode] = useState<SelectionOrderMode>('SET_PRIORITY');
  const [enabledCategories, setEnabledCategories] = useState<DetailedPlayerCategory[]>([
    ...ALL_CATEGORIES,
  ]);
  const [tradingDurationMinutes, setTradingDurationMinutes] = useState(15);
  const [maxTradesPerTeam, setMaxTradesPerTeam] = useState(5);
  const [allowCashTrades, setAllowCashTrades] = useState(true);
  const [allowMultiPlayerTrades, setAllowMultiPlayerTrades] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleCategory = (cat: DetailedPlayerCategory) => {
    setEnabledCategories((prev) => {
      if (prev.includes(cat)) {
        if (prev.length === 1) return prev;
        return prev.filter((c) => c !== cat);
      }
      return [...prev, cat];
    });
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiRequest<{ room: RoomSnapshot }>('/api/rooms', {
        method: 'POST',
        body: {
          name: name.trim() || 'IPL 2027 Mega Auction',
          displayName: (displayName || profile?.displayName || 'Auction Host').trim(),
          hostTeamCode,
          rules: {
            startingPurseLakhs: Math.round(startingPurseCr * 100),
            maxSquadSize,
            minSquadSize: Math.min(minSquadSize, maxSquadSize),
            maxOverseas: Math.min(maxOverseas, maxSquadSize),
            minIndian: Math.min(minIndian, maxSquadSize),
            countdownSeconds,
            incrementMode,
            fixedIncrementLakhs,
            minBasePriceLakhs,
            selectionOrderMode,
            enabledRoles: [...ALL_ROLES],
            enabledCategories,
            teamAssignmentMode,
            tradingDurationMinutes,
            maxTradesPerTeam,
            allowCashTrades,
            allowMultiPlayerTrades,
          },
        },
      });
      navigate(`/room/${res.room.code}/lobby`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create auction room.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="max-w-4xl mx-auto">
        <div className="border-b border-white/10 pb-6 mb-8">
          <p className="text-xs font-medium text-[#D9A441] tracking-wide mb-1">
            Private Human Multiplayer Setup
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-wide">
            Create Auction Room
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Configure IPL 2027 mega auction rules. As the room creator, you act as the human
            auctioneer and can also manage your own franchise.
          </p>
        </div>

        <form onSubmit={handleCreate} className="space-y-8">
          {/* Basic Identity */}
          <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-6 space-y-5">
            <h2 className="font-display text-xl font-bold text-white tracking-wide">
              01. Room &amp; Host Details
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label htmlFor="room-name" className="block text-xs font-semibold text-slate-300 mb-2">
                  Auction Room Name
                </label>
                <input
                  id="room-name"
                  type="text"
                  required
                  maxLength={64}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg bg-[#06080D] border border-white/15 px-4 py-2.5 text-sm text-white focus:border-[#D9A441] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="host-name" className="block text-xs font-semibold text-slate-300 mb-2">
                  Your Display Name
                </label>
                <input
                  id="host-name"
                  type="text"
                  required
                  maxLength={40}
                  value={displayName || profile?.displayName || ''}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-lg bg-[#06080D] border border-white/15 px-4 py-2.5 text-sm text-white focus:border-[#D9A441] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-300 mb-2">Franchise Assignment Mode</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setTeamAssignmentMode('SELF_SELECT')}
                  className={`text-left p-4 rounded-lg border transition-colors cursor-pointer ${
                    teamAssignmentMode === 'SELF_SELECT'
                      ? 'bg-[#D9A441]/12 border-[#D9A441] text-white'
                      : 'bg-[#06080D] border-white/10 text-slate-400 hover:border-white/25'
                  }`}
                >
                  <p className="text-sm font-semibold text-white">Participants Select Own Team</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Friends claim any available IPL franchise directly in the lobby.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setTeamAssignmentMode('HOST_ASSIGN')}
                  className={`text-left p-4 rounded-lg border transition-colors cursor-pointer ${
                    teamAssignmentMode === 'HOST_ASSIGN'
                      ? 'bg-[#D9A441]/12 border-[#D9A441] text-white'
                      : 'bg-[#06080D] border-white/10 text-slate-400 hover:border-white/25'
                  }`}
                >
                  <p className="text-sm font-semibold text-white">Host Assigns Franchises</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Only you can assign each connected friend to an IPL franchise.
                  </p>
                </button>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold text-slate-300">Your Initial Franchise (Optional)</p>
                {hostTeamCode && (
                  <button
                    type="button"
                    onClick={() => setHostTeamCode(null)}
                    className="text-xs text-slate-400 hover:text-white cursor-pointer"
                  >
                    Host as Neutral Auctioneer
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {IPL_FRANCHISES.map((team) => {
                  const selected = hostTeamCode === team.code;
                  return (
                    <button
                      key={team.code}
                      type="button"
                      onClick={() => setHostTeamCode(team.code)}
                      className={`flex items-center gap-2.5 p-2.5 rounded-lg border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#D9A441]/15 border-[#D9A441] text-white'
                          : 'bg-[#06080D] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <FranchiseCrest code={team.code} size="sm" />
                      <span className="font-display font-bold text-sm tracking-wide">
                        {team.code}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Configurable Auction Rules */}
          <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-6 space-y-6">
            <h2 className="font-display text-xl font-bold text-white tracking-wide">
              02. Configurable Auction Rules
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  Starting Purse (₹ Crore)
                </label>
                <input
                  type="number"
                  min={20}
                  max={500}
                  step={5}
                  value={startingPurseCr}
                  onChange={(e) => setStartingPurseCr(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#06080D] border border-white/15 px-3.5 py-2.5 text-sm font-mono-num text-white focus:border-[#D9A441] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  Maximum Squad Size
                </label>
                <input
                  type="number"
                  min={11}
                  max={35}
                  value={maxSquadSize}
                  onChange={(e) => setMaxSquadSize(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#06080D] border border-white/15 px-3.5 py-2.5 text-sm font-mono-num text-white focus:border-[#D9A441] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  Minimum Squad Size
                </label>
                <input
                  type="number"
                  min={1}
                  max={maxSquadSize}
                  value={minSquadSize}
                  onChange={(e) => setMinSquadSize(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#06080D] border border-white/15 px-3.5 py-2.5 text-sm font-mono-num text-white focus:border-[#D9A441] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  Max Overseas Players
                </label>
                <input
                  type="number"
                  min={0}
                  max={maxSquadSize}
                  value={maxOverseas}
                  onChange={(e) => setMaxOverseas(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#06080D] border border-white/15 px-3.5 py-2.5 text-sm font-mono-num text-white focus:border-[#D9A441] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  Min Indian Players
                </label>
                <input
                  type="number"
                  min={0}
                  max={maxSquadSize}
                  value={minIndian}
                  onChange={(e) => setMinIndian(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#06080D] border border-white/15 px-3.5 py-2.5 text-sm font-mono-num text-white focus:border-[#D9A441] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  Bid Countdown Timer (Seconds)
                </label>
                <input
                  type="number"
                  min={5}
                  max={60}
                  value={countdownSeconds}
                  onChange={(e) => setCountdownSeconds(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#06080D] border border-white/15 px-3.5 py-2.5 text-sm font-mono-num text-white focus:border-[#D9A441] focus:outline-none"
                />
              </div>
            </div>

            {/* Bidding Increment Mode */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-white/10">
              <div>
                <p className="text-xs font-semibold text-slate-300 mb-2">Bidding Increment Mode</p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIncrementMode('SLAB')}
                    className={`flex-1 py-2.5 px-3 text-xs font-semibold rounded-lg border cursor-pointer ${
                      incrementMode === 'SLAB'
                        ? 'bg-[#2563EB] border-[#3B82F6] text-white'
                        : 'bg-[#06080D] border-white/10 text-slate-300'
                    }`}
                  >
                    Official IPL Price Slabs
                  </button>
                  <button
                    type="button"
                    onClick={() => setIncrementMode('FIXED')}
                    className={`flex-1 py-2.5 px-3 text-xs font-semibold rounded-lg border cursor-pointer ${
                      incrementMode === 'FIXED'
                        ? 'bg-[#2563EB] border-[#3B82F6] text-white'
                        : 'bg-[#06080D] border-white/10 text-slate-300'
                    }`}
                  >
                    Fixed Increment
                  </button>
                </div>
                <p className="text-xs text-slate-500 mt-2">
                  {incrementMode === 'SLAB'
                    ? '< ₹1 Cr: +₹5L · ₹1–2 Cr: +₹10L · ₹2–5 Cr: +₹20L · ₹5–10 Cr: +₹25L · ₹10 Cr+: +₹50L'
                    : 'Every bid increases by the exact fixed increment selected on the right.'}
                </p>
              </div>

              {incrementMode === 'FIXED' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-2">
                    Fixed Increment (₹ Lakhs)
                  </label>
                  <select
                    value={fixedIncrementLakhs}
                    onChange={(e) => setFixedIncrementLakhs(Number(e.target.value))}
                    className="w-full rounded-lg bg-[#06080D] border border-white/15 px-3.5 py-2.5 text-sm font-mono-num text-white focus:border-[#D9A441] focus:outline-none"
                  >
                    <option value={10}>₹10 Lakh</option>
                    <option value={20}>₹20 Lakh</option>
                    <option value={25}>₹25 Lakh</option>
                    <option value={50}>₹50 Lakh</option>
                    <option value={100}>₹1.00 Crore</option>
                  </select>
                </div>
              )}
            </div>

            {/* Minimum Base Price, Selection Order & Trading Window */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-white/10">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  Minimum Base Price
                </label>
                <select
                  value={minBasePriceLakhs}
                  onChange={(e) => setMinBasePriceLakhs(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#06080D] border border-white/15 px-3.5 py-2.5 text-sm font-mono-num text-white focus:border-[#D9A441] focus:outline-none"
                >
                  <option value={20}>₹20 Lakhs (Full 440 Pool)</option>
                  <option value={30}>₹30 Lakhs+</option>
                  <option value={50}>₹50 Lakhs+</option>
                  <option value={75}>₹75 Lakhs+</option>
                  <option value={100}>₹1.00 Crore+</option>
                  <option value={150}>₹1.50 Crore+</option>
                  <option value={200}>₹2.00 Crore (Marquee Only)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  Player Selection Order
                </label>
                <select
                  value={selectionOrderMode}
                  onChange={(e) => setSelectionOrderMode(e.target.value as SelectionOrderMode)}
                  className="w-full rounded-lg bg-[#06080D] border border-white/15 px-3.5 py-2.5 text-sm text-white focus:border-[#D9A441] focus:outline-none"
                >
                  <option value="SET_PRIORITY">Official Marquee & Set Priority</option>
                  <option value="BASE_PRICE_DESC">Highest Base Price First</option>
                  <option value="ROLE_GROUPED">Grouped by Role</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  Trading Window (Minutes)
                </label>
                <input
                  type="number"
                  min={2}
                  max={120}
                  value={tradingDurationMinutes}
                  onChange={(e) => setTradingDurationMinutes(Number(e.target.value) || 15)}
                  className="w-full rounded-lg bg-[#06080D] border border-white/15 px-3.5 py-2.5 text-sm font-mono-num text-white focus:border-[#D9A441] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#06080D] px-3.5 py-2.5 text-xs font-semibold text-slate-300">
                <span>Max Trades / Team</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={maxTradesPerTeam}
                  onChange={(e) => setMaxTradesPerTeam(Number(e.target.value) || 5)}
                  className="w-16 rounded border border-white/15 bg-[#0B0F17] px-2 py-1 text-right font-mono text-white"
                />
              </label>
              <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#06080D] px-3.5 py-2.5 text-xs font-semibold text-slate-300 cursor-pointer">
                <span>Cash Trades Allowed</span>
                <input
                  type="checkbox"
                  checked={allowCashTrades}
                  onChange={(e) => setAllowCashTrades(e.target.checked)}
                  className="h-4 w-4 accent-[#D9A441]"
                />
              </label>
              <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#06080D] px-3.5 py-2.5 text-xs font-semibold text-slate-300 cursor-pointer">
                <span>Multi-Player Trades</span>
                <input
                  type="checkbox"
                  checked={allowMultiPlayerTrades}
                  onChange={(e) => setAllowMultiPlayerTrades(e.target.checked)}
                  className="h-4 w-4 accent-[#D9A441]"
                />
              </label>
            </div>

            {/* Included Player Categories (6 Detailed Categories) */}
            <div className="pt-2 border-t border-white/10">
              <p className="text-xs font-semibold text-slate-300 mb-2.5">
                Included Player Categories ({enabledCategories.length}/6 — Editable Anytime Before Start)
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {ALL_CATEGORIES.map((cat) => {
                  const active = enabledCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleCategory(cat)}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#D9A441]/15 border-[#D9A441] text-[#F4D078]'
                          : 'bg-[#06080D] border-white/10 text-slate-500'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-300">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-4">
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="px-5 py-3 rounded-lg border border-white/15 text-sm font-semibold text-slate-300 hover:bg-white/5 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-7 py-3 rounded-lg bg-[#D9A441] text-[#06080D] text-sm font-semibold hover:bg-[#F0C45E] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? 'Creating Room...' : 'Create Room & Open Lobby'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
