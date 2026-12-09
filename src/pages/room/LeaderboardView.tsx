import { useMemo, useState } from 'react';
import { Award, Shield, TrendingDown, TrendingUp, Trophy, Users } from 'lucide-react';
import { FranchiseCrest } from '../../components/FranchiseCrest.tsx';
import { FRANCHISE_MAP } from '../../shared/franchises.ts';
import {
  evaluateSquadBalance,
  formatLakhs,
  formatLakhsCompact,
} from '../../shared/auctionRules.ts';
import { calculateTeamStrength } from '../../shared/teamStrength.ts';
import type { RoomSnapshot } from '../../shared/types.ts';

interface LeaderboardViewProps {
  room: RoomSnapshot;
}

type SortKey = 'strength' | 'purse' | 'spent' | 'players';

export function LeaderboardView({ room }: LeaderboardViewProps) {
  const [sortKey, setSortKey] = useState<SortKey>('strength');

  const franchises = useMemo(
    () => room.participants.filter((p) => Boolean(p.teamCode)),
    [room.participants],
  );

  const enriched = useMemo(() => {
    return franchises.map((p) => {
      const strength = calculateTeamStrength(p, room.rules);
      const balance = evaluateSquadBalance(p, room.rules);
      return { participant: p, strength, balance };
    });
  }, [franchises, room.rules]);

  const sortedRows = useMemo(() => {
    const copy = [...enriched];
    copy.sort((a, b) => {
      switch (sortKey) {
        case 'strength':
          if (b.strength.totalScore !== a.strength.totalScore) {
            return b.strength.totalScore - a.strength.totalScore;
          }
          return b.participant.totalPlayers - a.participant.totalPlayers;
        case 'purse':
          return b.participant.remainingPurseLakhs - a.participant.remainingPurseLakhs;
        case 'spent':
          return b.participant.spentPurseLakhs - a.participant.spentPurseLakhs;
        case 'players':
          if (b.participant.totalPlayers !== a.participant.totalPlayers) {
            return b.participant.totalPlayers - a.participant.totalPlayers;
          }
          return b.strength.totalScore - a.strength.totalScore;
      }
    });
    return copy;
  }, [enriched, sortKey]);

  const highestSpender = useMemo(() => {
    if (enriched.length === 0) return null;
    return [...enriched].sort(
      (a, b) => b.participant.spentPurseLakhs - a.participant.spentPurseLakhs,
    )[0];
  }, [enriched]);

  const lowestSpender = useMemo(() => {
    if (enriched.length === 0) return null;
    return [...enriched].sort(
      (a, b) => a.participant.spentPurseLakhs - b.participant.spentPurseLakhs,
    )[0];
  }, [enriched]);

  const mostPlayers = useMemo(() => {
    if (enriched.length === 0) return null;
    return [...enriched].sort(
      (a, b) => b.participant.totalPlayers - a.participant.totalPlayers,
    )[0];
  }, [enriched]);

  const mostBalanced = useMemo(() => {
    if (enriched.length === 0) return null;
    return [...enriched].sort((a, b) => {
      if (b.balance.score !== a.balance.score) return b.balance.score - a.balance.score;
      return b.strength.totalScore - a.strength.totalScore;
    })[0];
  }, [enriched]);

  const strongestTeam = useMemo(() => {
    if (enriched.length === 0) return null;
    return [...enriched].sort((a, b) => b.strength.totalScore - a.strength.totalScore)[0];
  }, [enriched]);

  const mostExpensivePlayer = useMemo(() => {
    const sold = room.playerPool
      .filter((item) => item.status === 'SOLD' && item.soldPriceLakhs !== null)
      .sort((a, b) => (b.soldPriceLakhs ?? 0) - (a.soldPriceLakhs ?? 0));
    return sold[0] ?? null;
  }, [room.playerPool]);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="border-b border-white/10 pb-5">
        <p className="text-xs font-medium text-[#D9A441] tracking-wide mb-1">
          Live Broadcast Standings · Auto-Updated After Every Sale
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-wide">
          Live Auction Leaderboard
        </h1>
        <p className="mt-1.5 text-sm text-slate-400">
          Real-time franchise rankings across spending, remaining purse, squad balance, and
          rule-based Team Strength scores.
        </p>
      </div>

      {/* 6 Headline Live Leaderboard Highlights */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* 1. Highest Spending Franchise */}
        <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Highest Spending Franchise</span>
            <TrendingUp className="w-4 h-4 text-[#D9A441]" />
          </div>
          {highestSpender && highestSpender.participant.teamCode ? (
            <>
              <div className="flex items-center gap-3 pt-1">
                <FranchiseCrest code={highestSpender.participant.teamCode} size="sm" />
                <div>
                  <p className="font-display text-2xl font-bold text-white">
                    {FRANCHISE_MAP[highestSpender.participant.teamCode].name}
                  </p>
                  <p className="text-xs text-slate-400">{highestSpender.participant.displayName}</p>
                </div>
              </div>
              <p className="font-mono-num text-xl font-bold text-[#D9A441]">
                {formatLakhs(highestSpender.participant.spentPurseLakhs)} spent
              </p>
            </>
          ) : (
            <p className="text-sm text-slate-500">No franchises yet</p>
          )}
        </div>

        {/* 2. Lowest Spending Franchise */}
        <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Lowest Spending Franchise</span>
            <TrendingDown className="w-4 h-4 text-[#3B82F6]" />
          </div>
          {lowestSpender && lowestSpender.participant.teamCode ? (
            <>
              <div className="flex items-center gap-3 pt-1">
                <FranchiseCrest code={lowestSpender.participant.teamCode} size="sm" />
                <div>
                  <p className="font-display text-2xl font-bold text-white">
                    {FRANCHISE_MAP[lowestSpender.participant.teamCode].name}
                  </p>
                  <p className="text-xs text-slate-400">{lowestSpender.participant.displayName}</p>
                </div>
              </div>
              <p className="font-mono-num text-xl font-bold text-[#3B82F6]">
                {formatLakhs(lowestSpender.participant.spentPurseLakhs)} spent ·{' '}
                {formatLakhsCompact(lowestSpender.participant.remainingPurseLakhs)} left
              </p>
            </>
          ) : (
            <p className="text-sm text-slate-500">No franchises yet</p>
          )}
        </div>

        {/* 3. Most Expensive Player Purchased */}
        <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Most Expensive Player Purchased</span>
            <Trophy className="w-4 h-4 text-[#F0C45E]" />
          </div>
          {mostExpensivePlayer ? (
            <>
              <p className="font-display text-2xl font-bold text-white truncate pt-1">
                {mostExpensivePlayer.player.name}
              </p>
              <p className="font-mono-num text-xl font-bold text-[#F0C45E]">
                {formatLakhs(mostExpensivePlayer.soldPriceLakhs ?? 0)}
              </p>
              <p className="text-xs text-slate-400">
                Sold to {mostExpensivePlayer.soldToTeamCode} · {mostExpensivePlayer.player.role}
              </p>
            </>
          ) : (
            <p className="text-sm text-slate-500 pt-2">Awaiting first sale</p>
          )}
        </div>

        {/* 4. Most Players Purchased */}
        <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Most Players Purchased</span>
            <Users className="w-4 h-4 text-slate-300" />
          </div>
          {mostPlayers && mostPlayers.participant.teamCode ? (
            <>
              <div className="flex items-center gap-3 pt-1">
                <FranchiseCrest code={mostPlayers.participant.teamCode} size="sm" />
                <div>
                  <p className="font-display text-2xl font-bold text-white">
                    {FRANCHISE_MAP[mostPlayers.participant.teamCode].name}
                  </p>
                  <p className="text-xs text-slate-400">{mostPlayers.participant.displayName}</p>
                </div>
              </div>
              <p className="font-mono-num text-xl font-bold text-white">
                {mostPlayers.participant.totalPlayers}/{room.rules.maxSquadSize} Players
              </p>
            </>
          ) : (
            <p className="text-sm text-slate-500">No franchises yet</p>
          )}
        </div>

        {/* 5. Most Balanced Squad */}
        <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Most Balanced Squad</span>
            <Award className="w-4 h-4 text-emerald-400" />
          </div>
          {mostBalanced && mostBalanced.participant.teamCode ? (
            <>
              <div className="flex items-center gap-3 pt-1">
                <FranchiseCrest code={mostBalanced.participant.teamCode} size="sm" />
                <div>
                  <p className="font-display text-2xl font-bold text-white">
                    {FRANCHISE_MAP[mostBalanced.participant.teamCode].name}
                  </p>
                  <p className="text-xs text-slate-400">{mostBalanced.participant.displayName}</p>
                </div>
              </div>
              <p className="font-mono-num text-xl font-bold text-emerald-400">
                {mostBalanced.balance.score}% Quota & Role Balance
              </p>
            </>
          ) : (
            <p className="text-sm text-slate-500">No franchises yet</p>
          )}
        </div>

        {/* 6. Highest Team Strength Score */}
        <div className="rounded-xl bg-[#0B0F17] border border-[#D9A441]/30 p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Highest Team Strength Score</span>
            <Shield className="w-4 h-4 text-[#D9A441]" />
          </div>
          {strongestTeam && strongestTeam.participant.teamCode ? (
            <>
              <div className="flex items-center gap-3 pt-1">
                <FranchiseCrest code={strongestTeam.participant.teamCode} size="sm" />
                <div>
                  <p className="font-display text-2xl font-bold text-white">
                    {FRANCHISE_MAP[strongestTeam.participant.teamCode].name}
                  </p>
                  <p className="text-xs text-slate-400">{strongestTeam.strength.tierLabel}</p>
                </div>
              </div>
              <p className="font-mono-num text-xl font-bold text-[#F0C45E]">
                {strongestTeam.strength.totalScore} / 100 Strength
              </p>
            </>
          ) : (
            <p className="text-sm text-slate-500">No franchises yet</p>
          )}
        </div>
      </div>

      {/* Full Ranked Table: Remaining Purse & Strength Standings */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-bold text-white tracking-wide">
            Franchise Standings &amp; Remaining Purse Rankings
          </h2>
          <div className="flex flex-wrap items-center gap-1 bg-[#0B0F17] p-1 rounded-lg border border-white/10">
            {(
              [
                { id: 'strength', label: 'Team Strength' },
                { id: 'purse', label: 'Remaining Purse' },
                { id: 'spent', label: 'Total Spent' },
                { id: 'players', label: 'Squad Size' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortKey(opt.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  sortKey === opt.id
                    ? 'bg-[#D9A441] text-[#06080D]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl bg-[#0B0F17] border border-white/10 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 bg-[#080B12] text-xs text-slate-400">
                  <th className="py-3 px-4 font-semibold">Rank</th>
                  <th className="py-3 px-4 font-semibold">Franchise</th>
                  <th className="py-3 px-4 font-semibold">Owner</th>
                  <th className="py-3 px-4 font-semibold text-right">Strength / 100</th>
                  <th className="py-3 px-4 font-semibold text-right">Balance</th>
                  <th className="py-3 px-4 font-semibold text-right">Players (Ind/OS)</th>
                  <th className="py-3 px-4 font-semibold text-right">Spent</th>
                  <th className="py-3 px-4 font-semibold text-right">Remaining Purse</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-sm">
                {sortedRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      No franchises have joined this room yet.
                    </td>
                  </tr>
                ) : (
                  sortedRows.map(({ participant: f, strength, balance }, idx) => {
                    const code = f.teamCode!;
                    const franchise = FRANCHISE_MAP[code];
                    return (
                      <tr key={f.id} className="hover:bg-white/[0.02]">
                        <td className="py-3.5 px-4 font-mono-num text-sm font-bold text-[#D9A441]">
                          #{idx + 1}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <FranchiseCrest code={code} size="sm" />
                            <div>
                              <p className="font-display font-bold text-white">{franchise.name}</p>
                              <p className="text-[11px] text-slate-400">{strength.tierLabel}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-300">{f.displayName}</td>
                        <td className="py-3.5 px-4 text-right font-mono-num font-bold text-[#F0C45E]">
                          {strength.totalScore}/100
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-num text-xs font-semibold text-emerald-400">
                          {balance.score}%
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-num text-xs text-slate-200">
                          {f.totalPlayers}/{room.rules.maxSquadSize} ({f.indianCount}/{f.overseasCount})
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-num text-slate-200">
                          {formatLakhs(f.spentPurseLakhs)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-num font-bold text-[#D9A441]">
                          {formatLakhs(f.remainingPurseLakhs)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
