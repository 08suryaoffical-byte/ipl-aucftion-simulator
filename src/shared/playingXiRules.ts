import type { TeamCode } from './franchises.ts';
import type {
  FormationLayoutId,
  ParticipantState,
  PlayingXiConfig,
  SquadPlayer,
} from './types.ts';
import { calculateTeamStrength } from './teamStrength.ts';
import { getVerifiedPlayerStats } from '../data/verifiedPlayerStats.ts';

export const DEFAULT_PLAYING_XI_ROLES: string[] = [
  'Opening Batter',
  'Opening Batter',
  'Top-Order Batter',
  'Middle-Order Batter',
  'Finisher',
  'All-Rounder',
  'All-Rounder',
  'Spinner',
  'Fast Bowler',
  'Fast Bowler',
  'Fast Bowler',
];

export const ROLE_SUGGESTION_OPTIONS: string[] = [
  'Opening Batter',
  'Top-Order Batter',
  'Anchor Batter',
  'Middle-Order Batter',
  'Wicketkeeper-Batter',
  'Finisher',
  'Batting All-Rounder',
  'All-Rounder',
  'Bowling All-Rounder',
  'Spin All-Rounder',
  'Spinner',
  'Wrist Spinner',
  'Fast Bowler',
  'Death Bowler',
  'Powerplay Bowler',
];

export const FORMATION_LAYOUTS: Array<{
  id: FormationLayoutId;
  label: string;
  description: string;
}> = [
  {
    id: 'CLASSIC_T20',
    label: 'Classic T20 Order',
    description: 'Openers & top order around the pitch, finishers mid-ring, bowling unit deep.',
  },
  {
    id: 'ATTACKING_FIELD',
    label: 'Attacking Field Setup',
    description: 'WK behind stumps, slips/catching infielders, attacking pace & spin arcs.',
  },
  {
    id: 'BALANCED_XI',
    label: 'Balanced Squad Formation',
    description: 'Symmetric 3-4-4 visual showcase grouped by batting, all-round, and bowling units.',
  },
];

export interface PlayingXiValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  overseasInXi: number;
  indianInXi: number;
  keepersInXi: number;
}

export interface PlayingXiInput {
  playingXiPlayerIds: number[];
  battingOrderRoles: Record<string, string>;
  substitutePlayerIds: number[];
  captainPlayerId: number | null;
  viceCaptainPlayerId: number | null;
  wicketkeeperPlayerId: number | null;
  impactPlayerId: number | null;
  formationLayout: FormationLayoutId;
  isConfirmed?: boolean;
}

export function validatePlayingXi(
  squad: SquadPlayer[],
  input: PlayingXiInput,
  requireStrictConfirm = true,
): PlayingXiValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const squadMap = new Map<number, SquadPlayer>(squad.map((p) => [p.playerId, p]));
  const xiIds = Array.isArray(input.playingXiPlayerIds) ? input.playingXiPlayerIds : [];
  const uniqueXi = new Set(xiIds);

  if (uniqueXi.size !== xiIds.length) {
    errors.push('Playing XI contains duplicate players.');
  }

  for (const pid of xiIds) {
    if (!squadMap.has(pid)) {
      errors.push('Every player in the Playing XI must belong to your franchise squad.');
      break;
    }
  }

  if (requireStrictConfirm && xiIds.length !== 11) {
    errors.push(`Playing XI must contain exactly 11 players (currently ${xiIds.length}).`);
  } else if (!requireStrictConfirm && xiIds.length > 11) {
    errors.push(`Playing XI cannot exceed 11 players (currently ${xiIds.length}).`);
  }

  const xiPlayers = xiIds
    .map((id) => squadMap.get(id))
    .filter((p): p is SquadPlayer => Boolean(p));

  const overseasInXi = xiPlayers.filter((p) => p.isOverseas).length;
  const indianInXi = xiPlayers.length - overseasInXi;
  const keepersInXi = xiPlayers.filter((p) => p.role === 'Wicketkeeper').length;

  if (overseasInXi > 4) {
    errors.push(`Maximum 4 overseas players allowed in the Playing XI (currently ${overseasInXi}).`);
  }

  if (requireStrictConfirm) {
    if (!input.captainPlayerId || !uniqueXi.has(input.captainPlayerId)) {
      errors.push('Select 1 Captain from your Playing XI.');
    }
    if (!input.viceCaptainPlayerId || !uniqueXi.has(input.viceCaptainPlayerId)) {
      errors.push('Select 1 Vice-Captain from your Playing XI.');
    }
    if (
      input.captainPlayerId &&
      input.viceCaptainPlayerId &&
      input.captainPlayerId === input.viceCaptainPlayerId
    ) {
      errors.push('Captain and Vice-Captain must be two different players.');
    }
    if (!input.wicketkeeperPlayerId || !uniqueXi.has(input.wicketkeeperPlayerId)) {
      errors.push('Designate 1 Wicketkeeper from your Playing XI.');
    }
  } else {
    if (input.captainPlayerId && !uniqueXi.has(input.captainPlayerId)) {
      errors.push('Captain must be inside your Playing XI.');
    }
    if (input.viceCaptainPlayerId && !uniqueXi.has(input.viceCaptainPlayerId)) {
      errors.push('Vice-Captain must be inside your Playing XI.');
    }
    if (
      input.captainPlayerId &&
      input.viceCaptainPlayerId &&
      input.captainPlayerId === input.viceCaptainPlayerId
    ) {
      errors.push('Captain and Vice-Captain cannot be the same player.');
    }
    if (input.wicketkeeperPlayerId && !uniqueXi.has(input.wicketkeeperPlayerId)) {
      errors.push('Designated Wicketkeeper must be inside your Playing XI.');
    }
  }

  if (input.impactPlayerId !== null && input.impactPlayerId !== undefined) {
    if (!squadMap.has(input.impactPlayerId)) {
      errors.push('Impact Player must belong to your franchise squad.');
    } else if (uniqueXi.has(input.impactPlayerId)) {
      errors.push('Impact Player must be selected from substitutes outside the Playing XI.');
    }
  } else if (requireStrictConfirm && squad.length > 11) {
    warnings.push('No Impact Player selected yet — you can assign one from your substitutes.');
  }

  const subIds = Array.isArray(input.substitutePlayerIds) ? input.substitutePlayerIds : [];
  for (const sid of subIds) {
    if (!squadMap.has(sid)) {
      errors.push('Substitutes list contains a player not owned by your franchise.');
      break;
    }
    if (uniqueXi.has(sid)) {
      errors.push('A player cannot appear in both Playing XI and Substitutes.');
      break;
    }
  }

  if (keepersInXi === 0 && xiPlayers.length === 11) {
    warnings.push('No specialist Wicketkeeper role in Playing XI — designated keeper will keep wickets.');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    overseasInXi,
    indianInXi,
    keepersInXi,
  };
}

export function buildAutoSuggestedPlayingXi(
  squad: SquadPlayer[],
  teamCode: TeamCode,
  ownerUid: string,
): PlayingXiConfig {
  const byValue = [...squad].sort((a, b) => b.soldPriceLakhs - a.soldPriceLakhs);
  const picked: SquadPlayer[] = [];
  let overseas = 0;

  const canAdd = (p: SquadPlayer) => {
    if (picked.some((x) => x.playerId === p.playerId)) return false;
    if (picked.length >= 11) return false;
    if (p.isOverseas && overseas >= 4) return false;
    return true;
  };

  const tryPick = (predicate: (p: SquadPlayer) => boolean, limit: number) => {
    let count = 0;
    for (const p of byValue) {
      if (count >= limit) break;
      if (predicate(p) && canAdd(p)) {
        picked.push(p);
        if (p.isOverseas) overseas++;
        count++;
      }
    }
  };

  // Balanced T20 priority: 1 WK, 4 Batters, 2 All-Rounders, 1 Spinner, 3 Fast Bowlers, then fill
  tryPick((p) => p.role === 'Wicketkeeper', 1);
  tryPick((p) => p.role === 'Batsman', 4);
  tryPick((p) => p.role === 'All-Rounder', 2);
  tryPick((p) => p.detailedCategory === 'Spin Bowler', 1);
  tryPick((p) => p.role === 'Bowler', 3);
  tryPick(() => true, 11);

  // Order XI logically for batting order
  const roleOrder = (p: SquadPlayer): number => {
    if (p.role === 'Batsman') return 1;
    if (p.role === 'Wicketkeeper') return 2;
    if (p.role === 'All-Rounder') return 3;
    if (p.detailedCategory === 'Spin Bowler') return 4;
    return 5;
  };
  picked.sort((a, b) => roleOrder(a) - roleOrder(b) || b.soldPriceLakhs - a.soldPriceLakhs);

  const xiIds = picked.map((p) => p.playerId);
  const xiSet = new Set(xiIds);
  const substitutes = byValue.filter((p) => !xiSet.has(p.playerId)).map((p) => p.playerId);

  const battingOrderRoles: Record<string, string> = {};
  picked.forEach((p, idx) => {
    if (p.role === 'Wicketkeeper') {
      battingOrderRoles[String(p.playerId)] = 'Wicketkeeper-Batter';
    } else if (p.detailedCategory === 'Spin Bowler') {
      battingOrderRoles[String(p.playerId)] = 'Spinner';
    } else if (p.detailedCategory === 'Fast Bowler') {
      battingOrderRoles[String(p.playerId)] = 'Fast Bowler';
    } else {
      battingOrderRoles[String(p.playerId)] = DEFAULT_PLAYING_XI_ROLES[idx] || p.role;
    }
  });

  const wk = picked.find((p) => p.role === 'Wicketkeeper') ?? picked[0] ?? null;
  const sortedLeaders = [...picked].sort((a, b) => b.soldPriceLakhs - a.soldPriceLakhs);
  const captain = sortedLeaders[0] ?? null;
  const viceCaptain = sortedLeaders.find((p) => p.playerId !== captain?.playerId) ?? null;
  const impact = substitutes[0] ?? null;

  return {
    teamCode,
    ownerUid,
    playingXiPlayerIds: xiIds,
    battingOrderRoles,
    substitutePlayerIds: substitutes,
    captainPlayerId: captain?.playerId ?? null,
    viceCaptainPlayerId: viceCaptain?.playerId ?? null,
    wicketkeeperPlayerId: wk?.playerId ?? null,
    impactPlayerId: impact,
    formationLayout: 'CLASSIC_T20',
    isConfirmed: false,
    confirmedAt: null,
    updatedAt: new Date().toISOString(),
  };
}

export interface FranchiseComparisonMetrics {
  teamCode: TeamCode;
  ownerName: string;
  squadSize: number;
  xiConfirmed: boolean;
  xiSize: number;
  battingScore: number;
  bowlingScore: number;
  balanceScore: number;
  allRounderCount: number;
  overseasCount: number;
  overseasXiScore: number;
  totalSpentLakhs: number;
  auctionSpentLakhs: number;
  tradeCashNetLakhs: number;
  remainingPurseLakhs: number;
  overallStrength: number;
}

export interface FranchiseAwardCard {
  key: string;
  title: string;
  teamCode: TeamCode;
  ownerName: string;
  metricLabel: string;
  detail: string;
}

export interface FranchiseComparisonReport {
  metrics: FranchiseComparisonMetrics[];
  awards: FranchiseAwardCard[];
}

/**
 * Deterministic, rule-based franchise comparison using verified player roles,
 * verified historical IPL stats where available, squad balance, and purse accounting.
 * Zero AI scoring.
 */
export function evaluateFranchiseComparison(
  participants: ParticipantState[],
  playingXis: PlayingXiConfig[],
  rules: { minSquadSize: number; maxSquadSize: number; maxOverseas: number; minIndian?: number },
): FranchiseComparisonReport {
  const xiMap = new Map<TeamCode, PlayingXiConfig>(playingXis.map((x) => [x.teamCode, x]));
  const activeTeams = participants.filter((p) => p.teamCode !== null);

  const metrics: FranchiseComparisonMetrics[] = activeTeams.map((p) => {
    const teamCode = p.teamCode as TeamCode;
    const xi = xiMap.get(teamCode);
    const strength = calculateTeamStrength(p, {
      startingPurseLakhs: 12500,
      minSquadSize: rules.minSquadSize,
      maxSquadSize: rules.maxSquadSize,
      maxOverseas: rules.maxOverseas,
      minIndian: rules.minIndian ?? Math.max(0, rules.minSquadSize - rules.maxOverseas),
      countdownSeconds: 20,
      incrementMode: 'SLAB',
      fixedIncrementLakhs: 25,
      teamAssignmentMode: 'SELF_SELECT',
      minBasePriceLakhs: 20,
      selectionOrderMode: 'SET_PRIORITY',
      enabledRoles: ['Batsman', 'Bowler', 'All-Rounder', 'Wicketkeeper'],
      enabledCategories: [
        'Batsman',
        'Fast Bowler',
        'Spin Bowler',
        'All-Rounder',
        'Wicketkeeper',
        'Wicketkeeper-Batsman',
      ],
      tradingDurationMinutes: 10,
      maxTradesPerTeam: 5,
      allowCashTrades: true,
      allowMultiPlayerTrades: true,
      requireHostTradeApproval: false,
    });

    const batBreakdown = strength.breakdown.find((b) => b.key === 'batting')?.score ?? 0;
    const bowlBreakdown = strength.breakdown.find((b) => b.key === 'bowling')?.score ?? 0;

    const squadById = new Map(p.squad.map((sp) => [sp.playerId, sp]));
    const activeLineup =
      xi && xi.playingXiPlayerIds.length > 0
        ? xi.playingXiPlayerIds
            .map((id) => squadById.get(id))
            .filter((sp): sp is SquadPlayer => Boolean(sp))
        : p.squad;

    // Rule-based batting quality (0-100): role depth + verified IPL strike rate / runs bonus
    const battingPoints = batBreakdown * 4; // up to 80 base
    let verifiedBatBonus = 0;
    for (const sp of activeLineup) {
      if (sp.role === 'Batsman' || sp.role === 'Wicketkeeper' || sp.role === 'All-Rounder') {
        const stats = getVerifiedPlayerStats(sp.name);
        if (stats && stats.runs !== null && stats.runs >= 1000) verifiedBatBonus += 3;
        else if (stats && stats.runs !== null && stats.runs >= 300) verifiedBatBonus += 1.5;
      }
    }
    const battingScore = Math.min(100, Math.round(battingPoints + Math.min(20, verifiedBatBonus)));

    // Rule-based bowling quality (0-100): bowling depth + spin/pace mix + verified wickets
    const pacers = activeLineup.filter((sp) => sp.detailedCategory === 'Fast Bowler').length;
    const spinners = activeLineup.filter((sp) => sp.detailedCategory === 'Spin Bowler').length;
    let verifiedBowlBonus = 0;
    for (const sp of activeLineup) {
      const stats = getVerifiedPlayerStats(sp.name);
      if (stats && stats.wickets !== null && stats.wickets >= 50) verifiedBowlBonus += 3;
      else if (stats && stats.wickets !== null && stats.wickets >= 15) verifiedBowlBonus += 1.5;
    }
    const varietyBonus = (pacers >= 2 ? 6 : pacers * 3) + (spinners >= 1 ? 6 : 0);
    const bowlingScore = Math.min(
      100,
      Math.round(bowlBreakdown * 3.6 + varietyBonus + Math.min(16, verifiedBowlBonus)),
    );

    // Overseas combination quality (0-100)
    const overseasInLineup = activeLineup.filter((sp) => sp.isOverseas);
    const overseasRoles = new Set(overseasInLineup.map((sp) => sp.role)).size;
    const overseasValueScore = Math.min(
      50,
      Math.round(
        overseasInLineup.reduce((acc, sp) => acc + sp.soldPriceLakhs, 0) / 80,
      ),
    );
    const overseasCountScore =
      overseasInLineup.length === 4 ? 35 : overseasInLineup.length * 8;
    const overseasXiScore = Math.min(
      100,
      overseasCountScore + overseasRoles * 5 + Math.min(25, Math.round(overseasValueScore * 0.5)),
    );

    // Overall balance score (0-100)
    const allRounders = p.roleCounts['All-Rounder'] ?? 0;
    const balanceScore = Math.min(
      100,
      Math.round(
        strength.totalScore * 0.65 +
          Math.min(15, allRounders * 4) +
          (xi?.isConfirmed ? 10 : 0) +
          (pacers >= 2 && spinners >= 1 ? 10 : 4),
      ),
    );

    return {
      teamCode,
      ownerName: p.displayName,
      squadSize: p.totalPlayers,
      xiConfirmed: Boolean(xi?.isConfirmed),
      xiSize: xi?.playingXiPlayerIds.length ?? 0,
      battingScore,
      bowlingScore,
      balanceScore,
      allRounderCount: allRounders,
      overseasCount: p.overseasCount,
      overseasXiScore,
      totalSpentLakhs: p.spentPurseLakhs,
      auctionSpentLakhs: p.auctionSpentLakhs,
      tradeCashNetLakhs: p.tradeCashNetLakhs,
      remainingPurseLakhs: p.remainingPurseLakhs,
      overallStrength: strength.totalScore,
    };
  });

  if (metrics.length === 0) {
    return { metrics: [], awards: [] };
  }

  const pickMax = (fn: (m: FranchiseComparisonMetrics) => number) =>
    [...metrics].sort((a, b) => fn(b) - fn(a) || b.overallStrength - a.overallStrength)[0];
  const pickMin = (fn: (m: FranchiseComparisonMetrics) => number) =>
    [...metrics].sort((a, b) => fn(a) - fn(b) || b.overallStrength - a.overallStrength)[0];

  const fmtCr = (lakhs: number) => `₹${(lakhs / 100).toFixed(2)} Cr`;

  const bestBat = pickMax((m) => m.battingScore);
  const bestBowl = pickMax((m) => m.bowlingScore);
  const mostBalanced = pickMax((m) => m.balanceScore);
  const mostAllRounders = pickMax((m) => m.allRounderCount);
  const bestOverseas = pickMax((m) => m.overseasXiScore);
  const mostExpensive = pickMax((m) => m.totalSpentLakhs);
  const lowestSpend = pickMin((m) => m.totalSpentLakhs);
  const highestRemaining = pickMax((m) => m.remainingPurseLakhs);

  const awards: FranchiseAwardCard[] = [
    {
      key: 'BEST_BATTING',
      title: 'Best Batting Lineup',
      teamCode: bestBat.teamCode,
      ownerName: bestBat.ownerName,
      metricLabel: `${bestBat.battingScore}/100`,
      detail: 'Highest rule-based batting depth & verified IPL run pedigree.',
    },
    {
      key: 'BEST_BOWLING',
      title: 'Best Bowling Lineup',
      teamCode: bestBowl.teamCode,
      ownerName: bestBowl.ownerName,
      metricLabel: `${bestBowl.bowlingScore}/100`,
      detail: 'Strongest pace + spin variety and verified wicket-taking depth.',
    },
    {
      key: 'MOST_BALANCED',
      title: 'Most Balanced Team',
      teamCode: mostBalanced.teamCode,
      ownerName: mostBalanced.ownerName,
      metricLabel: `${mostBalanced.balanceScore}/100`,
      detail: 'Top combined balance across roles, XI completeness, and strength.',
    },
    {
      key: 'HIGHEST_ALL_ROUNDERS',
      title: 'Highest All-Rounders',
      teamCode: mostAllRounders.teamCode,
      ownerName: mostAllRounders.ownerName,
      metricLabel: `${mostAllRounders.allRounderCount} ARs`,
      detail: 'Deepest multi-skill flexibility in the tournament.',
    },
    {
      key: 'BEST_OVERSEAS',
      title: 'Best Overseas Combination',
      teamCode: bestOverseas.teamCode,
      ownerName: bestOverseas.ownerName,
      metricLabel: `${bestOverseas.overseasXiScore}/100`,
      detail: 'Optimal overseas role spread and impact value.',
    },
    {
      key: 'MOST_EXPENSIVE',
      title: 'Most Expensive Squad',
      teamCode: mostExpensive.teamCode,
      ownerName: mostExpensive.ownerName,
      metricLabel: fmtCr(mostExpensive.totalSpentLakhs),
      detail: `${mostExpensive.squadSize} players assembled via auction & trades.`,
    },
    {
      key: 'LOWEST_SPENDING',
      title: 'Lowest Spending Squad',
      teamCode: lowestSpend.teamCode,
      ownerName: lowestSpend.ownerName,
      metricLabel: fmtCr(lowestSpend.totalSpentLakhs),
      detail: `Most budget-disciplined roster across ${lowestSpend.squadSize} players.`,
    },
    {
      key: 'REMAINING_PURSE',
      title: 'Largest Remaining Purse',
      teamCode: highestRemaining.teamCode,
      ownerName: highestRemaining.ownerName,
      metricLabel: fmtCr(highestRemaining.remainingPurseLakhs),
      detail: 'Highest cash reserves remaining after auction & trading window.',
    },
  ];

  metrics.sort((a, b) => b.balanceScore - a.balanceScore || b.overallStrength - a.overallStrength);

  return { metrics, awards };
}
