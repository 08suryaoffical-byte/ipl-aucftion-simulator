import { AlertCircle, CheckCircle2, Shield } from 'lucide-react';
import { FranchiseCrest } from '../../components/FranchiseCrest.tsx';
import { FRANCHISE_MAP } from '../../shared/franchises.ts';
import {
  evaluateSquadBalance,
  formatLakhs,
} from '../../shared/auctionRules.ts';
import { calculateTeamStrength } from '../../shared/teamStrength.ts';
import type { RoomSnapshot } from '../../shared/types.ts';
import type { RoomTab } from '../../components/RoomSubNav.tsx';

interface MyTeamDashboardViewProps {
  room: RoomSnapshot;
  currentUid: string;
  onSelectTab: (tab: RoomTab) => void;
}

export function MyTeamDashboardView({
  room,
  currentUid,
  onSelectTab,
}: MyTeamDashboardViewProps) {
  const me = room.participants.find((p) => p.userUid === currentUid);

  if (!me || !me.teamCode) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center">
        <div className="max-w-lg mx-auto rounded-xl bg-[#0B0F17] border border-white/10 p-10">
          <h1 className="font-display text-3xl font-bold text-white tracking-wide">
            No Franchise Assigned Yet
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Claim an IPL franchise to track your purse, squad composition, overseas quota, and
            rule-based Team Strength score here.
          </p>
          <button
            type="button"
            onClick={() => onSelectTab('franchises')}
            className="mt-6 px-6 py-2.5 rounded-lg bg-[#D9A441] text-[#06080D] text-sm font-semibold cursor-pointer"
          >
            Select Franchise
          </button>
        </div>
      </div>
    );
  }

  const franchise = FRANCHISE_MAP[me.teamCode];
  const balance = evaluateSquadBalance(me, room.rules);
  const strength = calculateTeamStrength(me, room.rules);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Franchise Identity Header with authentic franchise accent hairline */}
      <div
        className="rounded-xl bg-[#0B0F17] border border-white/10 p-6 flex flex-col md:flex-row md:items-center justify-between gap-6"
        style={{ borderTopWidth: '3px', borderTopColor: franchise.primaryColor }}
      >
        <div className="flex items-center gap-4">
          <FranchiseCrest code={me.teamCode} size="xl" />
          <div>
            <p className="text-xs font-medium text-[#D9A441] tracking-wide">
              Owned by {me.displayName} · {franchise.homeGround}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-wide">
              {franchise.name}
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">
              Team Strength: <span className="font-mono-num font-bold text-[#F0C45E]">{strength.totalScore}/100</span>{' '}
              · {strength.tierLabel}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-6">
          <div>
            <span className="block text-xs text-slate-400">Total Purse</span>
            <span className="font-mono-num text-xl font-bold text-slate-200">
              {formatLakhs(room.rules.startingPurseLakhs)}
            </span>
          </div>
          <div>
            <span className="block text-xs text-slate-400">Remaining Purse</span>
            <span className="font-mono-num text-2xl font-bold text-[#D9A441]">
              {formatLakhs(me.remainingPurseLakhs)}
            </span>
          </div>
          <div>
            <span className="block text-xs text-slate-400">Spent So Far</span>
            <span className="font-mono-num text-xl font-bold text-white">
              {formatLakhs(me.spentPurseLakhs)}
            </span>
          </div>
        </div>
      </div>

      {/* Role & Quota Breakdown */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-4">
          <span className="text-xs text-slate-400">Players Bought</span>
          <p className="mt-1 font-mono-num text-2xl font-bold text-white">
            {me.totalPlayers}/{room.rules.maxSquadSize}
          </p>
        </div>
        <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-4">
          <span className="text-xs text-slate-400">Indian Players</span>
          <p className="mt-1 font-mono-num text-2xl font-bold text-white">
            {me.indianCount}
          </p>
        </div>
        <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-4">
          <span className="text-xs text-slate-400">Overseas</span>
          <p className="mt-1 font-mono-num text-2xl font-bold text-[#3B82F6]">
            {me.overseasCount}/{room.rules.maxOverseas}
          </p>
        </div>
        <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-4">
          <span className="text-xs text-slate-400">Batsmen</span>
          <p className="mt-1 font-mono-num text-2xl font-bold text-white">
            {me.roleCounts.Batsman}
          </p>
        </div>
        <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-4">
          <span className="text-xs text-slate-400">Bowlers</span>
          <p className="mt-1 font-mono-num text-2xl font-bold text-white">
            {me.roleCounts.Bowler}
          </p>
        </div>
        <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-4">
          <span className="text-xs text-slate-400">All-Rounders</span>
          <p className="mt-1 font-mono-num text-2xl font-bold text-white">
            {me.roleCounts['All-Rounder']}
          </p>
        </div>
        <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-4">
          <span className="text-xs text-slate-400">Wicketkeepers</span>
          <p className="mt-1 font-mono-num text-2xl font-bold text-white">
            {me.roleCounts.Wicketkeeper}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Squad Roster Table */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold text-white tracking-wide">
              Purchased Squad ({me.squad.length})
            </h2>
            <button
              type="button"
              onClick={() => onSelectTab('arena')}
              className="text-xs font-semibold text-[#D9A441] hover:text-[#F0C45E] cursor-pointer"
            >
              Return to Live Arena →
            </button>
          </div>

          <div className="rounded-xl bg-[#0B0F17] border border-white/10 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/10 bg-[#080B12] text-xs text-slate-400">
                    <th className="py-3 px-4 font-semibold">#</th>
                    <th className="py-3 px-4 font-semibold">Player Name</th>
                    <th className="py-3 px-4 font-semibold">Role</th>
                    <th className="py-3 px-4 font-semibold">Nationality</th>
                    <th className="py-3 px-4 font-semibold text-right">Purchase Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8 text-sm">
                  {me.squad.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-slate-400">
                        You have not purchased any players yet. Place bids in the Live Arena to build
                        your squad.
                      </td>
                    </tr>
                  ) : (
                    me.squad.map((sp, idx) => (
                      <tr key={sp.playerId} className="hover:bg-white/[0.02]">
                        <td className="py-3 px-4 font-mono-num text-xs text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-white">{sp.name}</p>
                          <p className="text-xs text-slate-500">
                            {sp.cappedStatus} · {sp.battingStyle}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-slate-200">{sp.role}</td>
                        <td className="py-3 px-4 text-xs text-slate-300">
                          {sp.nationality}
                          {sp.isOverseas && (
                            <span className="ml-1.5 text-[#3B82F6] font-semibold">OS</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num font-semibold text-[#D9A441]">
                          {formatLakhs(sp.soldPriceLakhs)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Transparent Rule-Based Team Strength Calculator + Quota Checks */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-5 space-y-4">
            <div className="flex items-end justify-between border-b border-white/10 pb-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#D9A441]">
                  <Shield className="w-4 h-4" />
                  Rule-Based Team Strength Calculator
                </div>
                <p className="font-display text-2xl font-bold text-white mt-1">
                  {strength.tierLabel}
                </p>
              </div>
              <div className="text-right">
                <span className="font-mono-num text-4xl font-bold text-[#F0C45E]">
                  {strength.totalScore}
                </span>
                <span className="font-mono-num text-sm text-slate-400"> / 100</span>
              </div>
            </div>

            <div className="space-y-3.5">
              {strength.breakdown.map((item) => {
                const pct = Math.round((item.score / Math.max(1, item.maxScore)) * 100);
                return (
                  <div key={item.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-200">{item.label}</span>
                      <span className="font-mono-num font-bold text-[#D9A441]">
                        {item.score}/{item.maxScore}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-[#D9A441] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-400 leading-snug">{item.explanation}</p>
                  </div>
                );
              })}
            </div>

            <p className="pt-3 border-t border-white/10 text-[11px] text-slate-500 leading-relaxed">
              Formula: Transparent 100-point rule engine combining Batting (20), Bowling + Pace/Spin
              Variety (20), All-Rounders (15), Wicketkeepers (10), Indian Quota (12), Overseas
              Balance (10), and Squad Completeness (13) using verified IPL career records and roles.
            </p>
          </div>

          {/* Squad Rule Compliance Checklist */}
          <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="font-display text-lg font-bold text-white tracking-wide">
                Auction Quota Checklist
              </h3>
              <span className="font-mono-num text-sm font-bold text-emerald-400">
                {balance.score}%
              </span>
            </div>
            <div className="divide-y divide-white/8">
              {balance.checks.map((chk) => (
                <div key={chk.label} className="py-2 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-2 text-slate-200">
                    {chk.met ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                    )}
                    {chk.label}
                  </span>
                  <span
                    className={`font-mono-num font-semibold ${
                      chk.met ? 'text-emerald-400' : 'text-slate-400'
                    }`}
                  >
                    {chk.detail}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
