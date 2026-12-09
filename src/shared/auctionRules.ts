import type { IncrementMode, ParticipantState, PlayerRecord, RoomRulesConfig } from './types.ts';

/**
 * Computes the next valid bid increment in Lakhs based on official IPL price slabs
 * or fixed increment configuration.
 */
export function getBidIncrementLakhs(
  currentBidLakhs: number,
  incrementMode: IncrementMode,
  fixedIncrementLakhs: number,
): number {
  if (incrementMode === 'FIXED') {
    return Math.max(5, fixedIncrementLakhs);
  }
  if (currentBidLakhs < 100) return 5; // Under ₹1 Cr -> +₹5L
  if (currentBidLakhs < 200) return 10; // ₹1 Cr - ₹2 Cr -> +₹10L
  if (currentBidLakhs < 500) return 20; // ₹2 Cr - ₹5 Cr -> +₹20L
  if (currentBidLakhs < 1000) return 25; // ₹5 Cr - ₹10 Cr -> +₹25L
  return 50; // ₹10 Cr+ -> +₹50L
}

/**
 * Computes the exact next bid amount in Lakhs for the current player on the block.
 * If no franchise has bid yet, the opening bid equals the player's base price.
 */
export function getNextBidLakhs(
  currentBidLakhs: number,
  hasAnyBid: boolean,
  basePriceLakhs: number,
  incrementMode: IncrementMode,
  fixedIncrementLakhs: number,
): number {
  if (!hasAnyBid || currentBidLakhs <= 0) {
    return basePriceLakhs;
  }
  return currentBidLakhs + getBidIncrementLakhs(currentBidLakhs, incrementMode, fixedIncrementLakhs);
}

/**
 * Validates whether a human participant's franchise is eligible to place the next bid.
 */
export function validateParticipantBid(params: {
  participant: Pick<
    ParticipantState,
    'teamCode' | 'remainingPurseLakhs' | 'totalPlayers' | 'overseasCount' | 'indianCount' | 'hasPassedCurrent'
  >;
  currentPlayer: Pick<PlayerRecord, 'isOverseas'>;
  nextBidLakhs: number;
  currentHighestTeamCode: string | null;
  rules: Pick<RoomRulesConfig, 'maxSquadSize' | 'maxOverseas' | 'minIndian'>;
}): { allowed: boolean; reason?: string } {
  const { participant, currentPlayer, nextBidLakhs, currentHighestTeamCode, rules } = params;

  if (!participant.teamCode) {
    return { allowed: false, reason: 'Select a franchise before bidding.' };
  }
  if (participant.hasPassedCurrent) {
    return { allowed: false, reason: 'You passed on this player.' };
  }
  if (currentHighestTeamCode && currentHighestTeamCode === participant.teamCode) {
    return { allowed: false, reason: 'Your franchise holds the highest bid.' };
  }
  if (participant.totalPlayers >= rules.maxSquadSize) {
    return { allowed: false, reason: `Squad full (${participant.totalPlayers}/${rules.maxSquadSize}).` };
  }
  if (currentPlayer.isOverseas && participant.overseasCount >= rules.maxOverseas) {
    return {
      allowed: false,
      reason: `Overseas limit reached (${participant.overseasCount}/${rules.maxOverseas}).`,
    };
  }
  // Ensure purchasing an overseas player still leaves enough remaining squad slots for minimum Indian quota
  if (currentPlayer.isOverseas) {
    const slotsLeftAfterThis = rules.maxSquadSize - (participant.totalPlayers + 1);
    const indianStillNeeded = Math.max(0, rules.minIndian - participant.indianCount);
    if (slotsLeftAfterThis < indianStillNeeded) {
      return {
        allowed: false,
        reason: `Must reserve remaining slots for ${indianStillNeeded} Indian players.`,
      };
    }
  }
  if (nextBidLakhs > participant.remainingPurseLakhs) {
    return {
      allowed: false,
      reason: `Insufficient purse (${formatLakhs(participant.remainingPurseLakhs)} remaining).`,
    };
  }

  return { allowed: true };
}

/**
 * Formats an integer Lakhs amount into crisp IPL Indian currency format.
 * Examples: 12500 -> "₹125.00 Cr", 900 -> "₹9.00 Cr", 75 -> "₹75 Lakh"
 */
export function formatLakhs(lakhs: number): string {
  if (!Number.isFinite(lakhs) || lakhs <= 0) return '₹0';
  if (lakhs >= 100) {
    const cr = lakhs / 100;
    return `₹${cr.toFixed(2)} Cr`;
  }
  return `₹${lakhs} Lakh`;
}

export function formatLakhsCompact(lakhs: number): string {
  if (!Number.isFinite(lakhs) || lakhs <= 0) return '₹0';
  if (lakhs >= 100) {
    const cr = lakhs / 100;
    return `₹${Number.isInteger(cr) ? cr.toFixed(0) : cr.toFixed(2).replace(/0$/, '')} Cr`;
  }
  return `₹${lakhs}L`;
}

/**
 * Computes a deterministic squad balance score (0-100) based on IPL roster construction rules.
 */
export function evaluateSquadBalance(
  participant: ParticipantState,
  rules: RoomRulesConfig,
): {
  score: number;
  checks: { label: string; met: boolean; detail: string }[];
} {
  const batsmen = participant.roleCounts.Batsman;
  const bowlers = participant.roleCounts.Bowler;
  const allRounders = participant.roleCounts['All-Rounder'];
  const keepers = participant.roleCounts.Wicketkeeper;

  const checks = [
    {
      label: 'Minimum Squad',
      met: participant.totalPlayers >= rules.minSquadSize,
      detail: `${participant.totalPlayers}/${rules.minSquadSize} min`,
    },
    {
      label: 'Indian Core',
      met: participant.indianCount >= rules.minIndian,
      detail: `${participant.indianCount}/${rules.minIndian} Indian`,
    },
    {
      label: 'Overseas Cap',
      met: participant.overseasCount <= rules.maxOverseas,
      detail: `${participant.overseasCount}/${rules.maxOverseas} max`,
    },
    {
      label: 'Wicketkeepers',
      met: keepers >= 2,
      detail: `${keepers} (target 2+)`,
    },
    {
      label: 'Batters',
      met: batsmen >= 5,
      detail: `${batsmen} (target 5+)`,
    },
    {
      label: 'All-Rounders',
      met: allRounders >= 4,
      detail: `${allRounders} (target 4+)`,
    },
    {
      label: 'Bowlers',
      met: bowlers >= 6,
      detail: `${bowlers} (target 6+)`,
    },
  ];

  const metCount = checks.filter((c) => c.met).length;
  const roleVarietyBonus =
    (batsmen > 0 ? 1 : 0) +
    (bowlers > 0 ? 1 : 0) +
    (allRounders > 0 ? 1 : 0) +
    (keepers > 0 ? 1 : 0);
  const rawScore = Math.round((metCount / checks.length) * 80 + (roleVarietyBonus / 4) * 20);
  return {
    score: participant.totalPlayers === 0 ? 0 : rawScore,
    checks,
  };
}
