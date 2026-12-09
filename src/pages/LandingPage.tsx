import { ArrowRight, Gavel, Shield, Users } from 'lucide-react';
import { FranchiseCrest } from '../components/FranchiseCrest.tsx';
import { IPL_FRANCHISES } from '../shared/franchises.ts';
import { useAuth } from '../context/AuthContext.tsx';

interface LandingPageProps {
  navigate: (path: string) => void;
}

export function LandingPage({ navigate }: LandingPageProps) {
  const { firebaseUser } = useAuth();

  return (
    <div className="bg-[#06080D] text-slate-100">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-white/10">
        <div className="absolute inset-0">
          <img
            src="/src/assets/images/hero_ipl_stadium_1796742292138.jpg"
            alt="IPL 2027 Night Cricket Stadium Floodlights"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#06080D] via-[#06080D]/88 to-[#06080D]/60" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#06080D] via-transparent to-[#06080D]/40" />
        </div>

        <div className="relative max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-28">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center">
              <p className="text-sm font-medium text-[#D9A441] tracking-wide mb-4">
                Human vs Human Multiplayer · Zero AI Bidders · 282 Shortlisted Players
              </p>
              <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight text-white leading-[1.03] text-balance">
                IPL 2027 Mega Auction Arena
              </h1>
              <p className="mt-6 text-base sm:text-lg text-slate-300 max-w-2xl leading-relaxed">
                Create a private auction room, invite up to 10 friends across devices, claim your
                IPL franchise, and battle in real time for all 282 shortlisted Indian and overseas
                cricketers with a ₹125 Crore purse and live auctioneer control.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => navigate(firebaseUser ? '/create-room' : '/auth')}
                  className="inline-flex items-center gap-2 px-7 py-3.5 rounded-lg bg-[#D9A441] text-[#06080D] font-semibold text-sm hover:bg-[#F0C45E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {firebaseUser ? 'Create Auction Room' : 'Enter the Auction Arena'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate(firebaseUser ? '/join-room' : '/players')}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg border border-white/15 bg-white/5 text-white font-semibold text-sm hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {firebaseUser ? 'Join with Room Code' : 'Browse 282 Players'}
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col">
              <div className="relative flex-1 rounded-xl overflow-hidden border border-white/12 bg-[#0B0F17] min-h-[280px]">
                <img
                  src="/src/assets/images/auction_podium_stage_1796742294528.jpg"
                  alt="IPL Mega Auction Broadcast Stage"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#06080D] via-[#06080D]/30 to-transparent" />
                <div className="absolute bottom-0 inset-x-0 p-6">
                  <div className="flex items-center justify-between text-xs text-slate-300 mb-1.5">
                    <span>Synchronized Live Gavel</span>
                    <span className="font-mono-num text-[#D9A441]">₹125.00 Cr Purse</span>
                  </div>
                  <p className="font-display text-2xl font-bold text-white tracking-wide">
                    Every Bid Placed by Real Friends
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Full-width 4-column quantitative KPI strip */}
          <div className="mt-14 pt-8 border-t border-white/10 grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <p className="font-mono-num text-3xl sm:text-4xl font-bold text-white">282</p>
              <p className="mt-1 text-sm text-slate-400">
                Shortlisted Players · 208 Indian &amp; 74 Overseas
              </p>
            </div>
            <div>
              <p className="font-mono-num text-3xl sm:text-4xl font-bold text-[#D9A441]">₹125 Cr</p>
              <p className="mt-1 text-sm text-slate-400">
                Default Franchise Purse · Configurable Rules
              </p>
            </div>
            <div>
              <p className="font-mono-num text-3xl sm:text-4xl font-bold text-white">2–10</p>
              <p className="mt-1 text-sm text-slate-400">
                Human Franchise Owners · One Owner per Team
              </p>
            </div>
            <div>
              <p className="font-mono-num text-3xl sm:text-4xl font-bold text-[#3B82F6]">100%</p>
              <p className="mt-1 text-sm text-slate-400">
                Server-Validated Real-Time Human Bidding
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Ten Franchises Strip */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-16 border-b border-white/10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-wide">
              10 Iconic IPL Franchises
            </h2>
            <p className="mt-2 text-sm text-slate-400">
              Claim your franchise in the lobby or let the room host assign teams before the hammer drops.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/players')}
            className="text-sm font-semibold text-[#D9A441] hover:text-[#F0C45E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Inspect Full Player Pool →
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {IPL_FRANCHISES.map((team) => (
            <div
              key={team.code}
              className="rounded-xl bg-[#0B0F17] border border-white/10 p-4 flex items-center gap-3.5 hover:border-white/20 transition-colors"
            >
              <FranchiseCrest code={team.code} size="md" />
              <div className="min-w-0">
                <p className="font-display text-base font-bold text-white truncate tracking-wide">
                  {team.code}
                </p>
                <p className="text-xs text-slate-400 truncate">{team.name}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Auction Workflow & Safeguards */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col gap-6">
            <div className="rounded-xl overflow-hidden border border-white/10 bg-[#0B0F17]">
              <img
                src="/src/assets/images/auction_gavel_gold_1796742295725.jpg"
                alt="Gold and Ebony Auctioneer Gavel"
                referrerPolicy="no-referrer"
                className="w-full aspect-[4/3] object-cover"
              />
            </div>
            <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-5 flex items-center gap-4">
              <img
                src="/src/assets/images/cricket_ball_gold_leather_1796742293220.jpg"
                alt="Leather Cricket Ball with Gold Seam"
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-lg object-cover shrink-0 border border-white/10"
              />
              <div>
                <h3 className="font-display text-lg font-bold text-white tracking-wide">
                  Official Price Slabs &amp; Roster Caps
                </h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Enforces maximum 25-player squads, 8 overseas cap, minimum 12 Indian players, and
                  instant purse deductions.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col justify-between space-y-8">
            <div>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-wide">
                Built for Real Friends, Controlled by a Human Auctioneer
              </h2>
              <p className="mt-3 text-sm sm:text-base text-slate-400 leading-relaxed">
                Every bid travels over authenticated WebSockets to our PostgreSQL-backed server.
                No bots, no simulated opponents, and no client-side shortcuts.
              </p>
            </div>

            <div className="divide-y divide-white/10 border-t border-b border-white/10">
              <div className="py-5 flex items-start gap-4">
                <Users className="w-5 h-5 text-[#D9A441] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-base font-semibold text-white">
                    01. Private Rooms with Instant Invite Links
                  </h3>
                  <p className="mt-1 text-sm text-slate-400 leading-relaxed">
                    Generate a 6-character room code, share the link on WhatsApp or Discord, track
                    live connection status, and lock teams once everyone marks Ready.
                  </p>
                </div>
              </div>
              <div className="py-5 flex items-start gap-4">
                <Gavel className="w-5 h-5 text-[#3B82F6] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-base font-semibold text-white">
                    02. Live Synchronized Countdown &amp; Host Gavel Control
                  </h3>
                  <p className="mt-1 text-sm text-slate-400 leading-relaxed">
                    Each valid human bid resets the synchronized timer across every screen. The host
                    can pause, resume, skip, correct accidental bids, undo sales, or reopen unsold
                    players for an accelerated second round.
                  </p>
                </div>
              </div>
              <div className="py-5 flex items-start gap-4">
                <Shield className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-base font-semibold text-white">
                    03. Server-Side Purse Protection &amp; Persistent Results
                  </h3>
                  <p className="mt-1 text-sm text-slate-400 leading-relaxed">
                    Atomic server locking prevents duplicate bids, overspending, negative purses, or
                    double sales. Reconnecting devices restore the exact live auction state, and
                    complete auction reports are saved to history.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/10 py-8">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <span>IPL 2027 – The Ultimate Auction Arena · Real-Time Multiplayer Platform</span>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => navigate('/players')}
              className="hover:text-slate-300 transition-colors cursor-pointer"
            >
              282-Player Shortlist
            </button>
            <button
              type="button"
              onClick={() => navigate('/create-room')}
              className="hover:text-slate-300 transition-colors cursor-pointer"
            >
              Host an Auction
            </button>
            <button
              type="button"
              onClick={() => navigate('/join-room')}
              className="hover:text-slate-300 transition-colors cursor-pointer"
            >
              Join Room
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
