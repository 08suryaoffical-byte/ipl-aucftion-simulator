import { getVerifiedPlayerStats } from '../data/verifiedPlayerStats.ts';
import type { ParticipantState, RoomRulesConfig } from './types.ts';

export interface StrengthBreakdownItem {
  key: string;
  label: string;
  score: number;
  maxScore: number;
  explanation: string;
}

export interface TeamStrengthReport {
  totalScore: number;
  tierLabel: string;
  breakdown: StrengthBreakdownItem[];
}

/**
 * 100% transparent, deterministic, rule-based franchise strength calculator (0-100).
 * Combines role depth, quota compliance, squad completeness, and verified IPL career records.
 */
export function calculateTeamStrength(
  participant: ParticipantState,
  rules: RoomRulesConfig,
): TeamStrengthReport {
  if (participant.totalPlayers === 0) {
    return {
      totalScore: 0,
      tierLabel: 'Not Started',
      breakdown: [
        { key: 'batting', label: 'Batting Strength', score: 0, maxScore: 20, explanation: 'Target 5+ batters/WKs + verified IPL batting impact.' },
        { key: 'bowling', label: 'Bowling Strength', score: 0, maxScore: 20, explanation: 'Target 6+ bowlers + pace/spin variety + verified bowling record.' },
        { key: 'allrounders', label: 'All-Rounder Depth', score: 0, maxScore: 15, explanation: 'Target 4+ all-rounders for lineup flexibility.' },
        { key: 'wk', label: 'Wicketkeeping Availability', score: 0, maxScore: 10, explanation: '1 keeper = 6 pts; 2+ keepers (backup cover) = 10 pts.' },
        { key: 'indian', label: 'Indian Player Balance', score: 0, maxScore: 12, explanation: `Progress toward ${rules.minIndian} minimum Indian players.` },
        { key: 'overseas', label: 'Overseas Player Balance', score: 0, maxScore: 10, explanation: `Optimal overseas roster (4–${rules.maxOverseas}) within cap.` },
        { key: 'completeness', label: 'Squad Completeness', score: 0, maxScore: 13, explanation: `Progress toward ${rules.minSquadSize} minimum squad size.` },
      ],
    };
  }

  const squad = participant.squad;
  const batsmen = participant.roleCounts.Batsman;
  const bowlers = participant.roleCounts.Bowler;
  const allRounders = participant.roleCounts['All-Rounder'];
  const keepers = participant.roleCounts.Wicketkeeper;

  // 1. Batting Strength (max 20): 14 pts from batting depth (Batters + Keepers + 0.5*AR toward 7) + 6 pts verified IPL batting bonus
  const effectiveBatters = batsmen + keepers + allRounders * 0.5;
  const battingDepthPts = Math.min(14, (effectiveBatters / 7) * 14);
  let verifiedBatBonus = 0;
  for (const p of squad) {
    const st = getVerifiedPlayerStats(p.name);
    if (st && st.runs !== null && st.runs >= 1000 && st.strikeRate !== null && st.strikeRate >= 130) {
      verifiedBatBonus += 1.5;
    } else if (p.cappedStatus === 'Capped' && (p.role === 'Batsman' || p.role === 'Wicketkeeper')) {
      verifiedBatBonus += 0.6;
    }
  }
  const battingScore = Math.round(Math.min(20, battingDepthPts + Math.min(6, verifiedBatBonus)));

  // 2. Bowling Strength (max 20): 12 pts from bowling depth (Bowlers + 0.5*AR toward 7) + 4 pts pace/spin variety + 4 pts verified IPL wickets/economy
  const effectiveBowlers = bowlers + allRounders * 0.5;
  const bowlingDepthPts = Math.min(12, (effectiveBowlers / 7) * 12);
  const hasPace = squad.some((p) => /fast|medium/i.test(p.bowlingStyle));
  const hasSpin = squad.some((p) => /offbreak|legbreak|orthodox|spin/i.test(p.bowlingStyle));
  const varietyPts = (hasPace ? 2 : 0) + (hasSpin ? 2 : 0);
  let verifiedBowlBonus = 0;
  for (const p of squad) {
    const st = getVerifiedPlayerStats(p.name);
    if (st && st.wickets !== null && st.wickets >= 50) {
      verifiedBowlBonus += st.economy !== null && st.economy <= 8.5 ? 1.5 : 1.0;
    } else if (p.cappedStatus === 'Capped' && p.role === 'Bowler') {
      verifiedBowlBonus += 0.5;
    }
  }
  const bowlingScore = Math.round(
    Math.min(20, bowlingDepthPts + varietyPts + Math.min(4, verifiedBowlBonus)),
  );

  // 3. All-Rounder Strength (max 15): 4+ all-rounders = 15 pts
  const allRounderScore = Math.round(Math.min(15, (allRounders / 4) * 15));

  // 4. Wicketkeeping Availability (max 10): 0 = 0, 1 = 6, 2+ = 10
  const wkScore = keepers >= 2 ? 10 : keepers === 1 ? 6 : 0;

  // 5. Indian Player Balance (max 12)
  const indianTarget = Math.max(1, rules.minIndian);
  const indianScore = Math.round(Math.min(12, (participant.indianCount / indianTarget) * 12));

  // 6. Overseas Player Balance (max 10)
  const osIdealMin = Math.min(4, rules.maxOverseas);
  let overseasScore = 0;
  if (participant.overseasCount > rules.maxOverseas) {
    overseasScore = 0;
  } else if (rules.maxOverseas === 0) {
    overseasScore = 10;
  } else if (participant.overseasCount >= osIdealMin) {
    overseasScore = 10;
  } else {
    overseasScore = Math.round((participant.overseasCount / Math.max(1, osIdealMin)) * 10);
  }

  // 7. Squad Completeness (max 13)
  const minTarget = Math.max(1, rules.minSquadSize);
  const completenessScore = Math.round(
    Math.min(13, (participant.totalPlayers / minTarget) * 13),
  );

  const totalScore = Math.min(
    100,
    battingScore +
      bowlingScore +
      allRounderScore +
      wkScore +
      indianScore +
      overseasScore +
      completenessScore,
  );

  const tierLabel =
    totalScore >= 85
      ? 'Title Contender'
      : totalScore >= 70
        ? 'Playoff Ready'
        : totalScore >= 50
          ? 'Competitive Core'
          : totalScore >= 25
            ? 'Developing Roster'
            : 'Early Build';

  return {
    totalScore,
    tierLabel,
    breakdown: [
      {
        key: 'batting',
        label: 'Batting Strength',
        score: battingScore,
        maxScore: 20,
        explanation: `${batsmen} batters + ${keepers} WKs + ${allRounders} ARs (${effectiveBatters.toFixed(1)} batting units) plus verified IPL batting record.`,
      },
      {
        key: 'bowling',
        label: 'Bowling Strength',
        score: bowlingScore,
        maxScore: 20,
        explanation: `${bowlers} bowlers + ${allRounders} ARs · ${hasPace && hasSpin ? 'Pace & Spin covered' : hasPace ? 'Pace only (needs spin)' : hasSpin ? 'Spin only (needs pace)' : 'Needs bowlers'}.`,
      },
      {
        key: 'allrounders',
        label: 'All-Rounder Depth',
        score: allRounderScore,
        maxScore: 15,
        explanation: `${allRounders} all-rounders signed (target 4+ for full 15 pts).`,
      },
      {
        key: 'wk',
        label: 'Wicketkeeping Availability',
        score: wkScore,
        maxScore: 10,
        explanation: `${keepers} wicketkeeper${keepers === 1 ? '' : 's'} (1 = 6 pts, 2+ with backup = 10 pts).`,
      },
      {
        key: 'indian',
        label: 'Indian Player Balance',
        score: indianScore,
        maxScore: 12,
        explanation: `${participant.indianCount}/${rules.minIndian} minimum Indian players acquired.`,
      },
      {
        key: 'overseas',
        label: 'Overseas Player Balance',
        score: overseasScore,
        maxScore: 10,
        explanation: `${participant.overseasCount}/${rules.maxOverseas} overseas slots utilized (target ${osIdealMin}–${rules.maxOverseas}).`,
      },
      {
        key: 'completeness',
        label: 'Squad Completeness',
        score: completenessScore,
        maxScore: 13,
        explanation: `${participant.totalPlayers}/${rules.minSquadSize} minimum squad target completed.`,
      },
    ],
  };
}
