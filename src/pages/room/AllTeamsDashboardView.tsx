import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { FranchiseCrest } from '../../components/FranchiseCrest.tsx';
import { FRANCHISE_MAP } from '../../shared/franchises.ts';
import { formatLakhs, formatLakhsCompact } from '../../shared/auctionRules.ts';
import { calculateTeamStrength } from '../../shared/teamStrength.ts';
import type { RoomSnapshot } from '../../shared/types.ts';

interface AllTeamsDashboardViewProps {
  room: RoomSnapshot;
}

export function AllTeamsDashboardView({ room }: AllTeamsDashboardViewProps) {
  const franchises = room.participants.filter((p) => Boolean(p.teamCode));
  const [expandedTeam, setExpandedTeam] = useState<string | null>(
    franchises[0]?.teamCode ?? null,
  );

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="border-b border-white/10 pb-5">
        <p className="text-xs font-medium text-[#D9A441] tracking-wide mb-1">
          Live Multi-Franchise Overview
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-wide">
          All Participating Franchises ({franchises.length})
        </h1>
        <p className="mt-1.5 text-sm text-slate-400">
          Compare remaining purses, overseas slots, rule-based Team Strength scores, and purchased
          rosters across every human-owned franchise in this auction room.
        </p>
      </div>

      {franchises.length === 0 ? (
        <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-10 text-center text-slate-400">
          No franchises have been claimed yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {franchises.map((p) => {
            const teamCode = p.teamCode!;
            const franchise = FRANCHISE_MAP[teamCode];
            const strength = calculateTeamStrength(p, room.rules);
            const isExpanded = expandedTeam === teamCode;
            const purseSpentPct = Math.min(
              100,
              Math.round((p.spentPurseLakhs / Math.max(1, room.rules.startingPurseLakhs)) * 100),
            );

            return (
              <div
                key={p.id}
                className="rounded-xl bg-[#0B0F17] border border-white/10 overflow-hidden flex flex-col"
                style={{ borderTopWidth: '3px', borderTopColor: franchise.primaryColor }}
              >
                <div className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <FranchiseCrest code={teamCode} size="lg" />
                      <div className="min-w-0">
                        <h2 className="font-display text-2xl font-bold text-white tracking-wide truncate">
                          {franchise.name}
                        </h2>
                        <p className="text-xs text-slate-400">
                          Owner: {p.displayName} · {franchise.homeGround}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="block text-[11px] text-slate-400">Strength / Remaining</span>
                      <span className="font-mono-num text-lg font-bold text-[#F0C45E]">
                        {strength.totalScore}/100
                      </span>
                      <span className="mx-1.5 text-slate-600">·</span>
                      <span className="font-mono-num text-base font-bold text-[#D9A441]">
                        {formatLakhsCompact(p.remainingPurseLakhs)}
                      </span>
                    </div>
                  </div>

                  {/* Purse spent progress */}
                  <div>
                    <div className="flex justify-between text-xs text-slate-400 mb-1.5">
                      <span>
                        Spent: {formatLakhs(p.spentPurseLakhs)} · {strength.tierLabel}
                      </span>
                      <span className="font-mono-num">{purseSpentPct}% used</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full"
                        style={{
                          width: `${purseSpentPct}%`,
                          backgroundColor: franchise.primaryColor,
                        }}
                      />
                    </div>
                  </div>

                  {/* Role counts strip */}
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-2 border-t border-white/8 text-center">
                    <div>
                      <span className="block text-[10px] text-slate-500">SQUAD</span>
                      <span className="font-mono-num text-sm font-bold text-white">
                        {p.totalPlayers}/{room.rules.maxSquadSize}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-500">OVERSEAS</span>
                      <span className="font-mono-num text-sm font-bold text-[#3B82F6]">
                        {p.overseasCount}/{room.rules.maxOverseas}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-500">BAT</span>
                      <span className="font-mono-num text-sm font-bold text-slate-200">
                        {p.roleCounts.Batsman}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-500">BOWL</span>
                      <span className="font-mono-num text-sm font-bold text-slate-200">
                        {p.roleCounts.Bowler}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-500">AR</span>
                      <span className="font-mono-num text-sm font-bold text-slate-200">
                        {p.roleCounts['All-Rounder']}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-500">WK</span>
                      <span className="font-mono-num text-sm font-bold text-slate-200">
                        {p.roleCounts.Wicketkeeper}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Expand Roster & Strength Breakdown Toggle */}
                <button
                  type="button"
                  onClick={() => setExpandedTeam(isExpanded ? null : teamCode)}
                  className="w-full px-5 py-2.5 bg-[#080B12] border-t border-white/10 flex items-center justify-between text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                >
                  <span>
                    {isExpanded
                      ? 'Hide Squad & Strength Breakdown'
                      : `Inspect Squad (${p.squad.length} Players) & Strength`}
                  </span>
                  {isExpanded ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>

                {isExpanded && (
                  <div className="border-t border-white/10">
                    {/* Compact 7-metric strength bar strip */}
                    <div className="px-5 py-3 bg-[#06080D] border-b border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                      {strength.breakdown.map((b) => (
                        <div key={b.key} className="flex items-center justify-between gap-2">
                          <span className="text-slate-400 truncate">{b.label.split(' ')[0]}</span>
                          <span className="font-mono-num font-bold text-[#D9A441]">
                            {b.score}/{b.maxScore}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="divide-y divide-white/8 max-h-72 overflow-y-auto">
                      {p.squad.length === 0 ? (
                        <p className="px-5 py-4 text-xs text-slate-500">No players purchased yet.</p>
                      ) : (
                        p.squad.map((sp) => (
                          <div
                            key={sp.playerId}
                            className="px-5 py-2.5 flex items-center justify-between text-xs"
                          >
                            <div>
                              <p className="font-semibold text-white">{sp.name}</p>
                              <p className="text-slate-500">
                                {sp.role} · {sp.nationality}
                              </p>
                            </div>
                            <span className="font-mono-num font-semibold text-[#D9A441]">
                              {formatLakhsCompact(sp.soldPriceLakhs)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
