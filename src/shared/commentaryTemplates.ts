import { FRANCHISE_MAP, type TeamCode } from './franchises.ts';
import { formatLakhs, formatLakhsCompact } from './auctionRules.ts';

/**
 * 100% deterministic, event-based broadcast commentary templates (ZERO AI).
 */

export function commentaryAuctionStarted(roomName: string, teamCount: number): string {
  return `The gavel is raised! ${roomName} is officially underway with ${teamCount} franchises ready to bid.`;
}

export function commentaryPlayerPresented(params: {
  playerName: string;
  nationality: string;
  role: string;
  basePriceLakhs: number;
  lotNumber: number;
  roundNumber: number;
}): string {
  const roundPrefix = params.roundNumber > 1 ? `Round ${params.roundNumber} · ` : '';
  return `${roundPrefix}Lot #${params.lotNumber}: ${params.playerName} (${params.nationality} · ${params.role}) enters the stage at a base price of ${formatLakhsCompact(params.basePriceLakhs)}!`;
}

export function commentaryBidPlaced(params: {
  playerName: string;
  teamCode: TeamCode;
  amountLakhs: number;
  bidCountOnLot: number;
  distinctTeamsOnLot: number;
  isFirstBidByTeam: boolean;
}): string {
  const team = FRANCHISE_MAP[params.teamCode];
  const price = formatLakhs(params.amountLakhs);

  if (params.bidCountOnLot === 1) {
    return `${team.name} open the bidding for ${params.playerName} at ${price}!`;
  }
  if (params.isFirstBidByTeam && params.distinctTeamsOnLot >= 2) {
    return `${team.code} enters the bidding war! ${team.name} raise the paddle to ${price}!`;
  }
  if (params.amountLakhs >= 1500) {
    return `Blockbuster bidding! ${team.name} push ${params.playerName} to a massive ${price}!`;
  }
  if (params.bidCountOnLot >= 8) {
    return `The bidding war is getting intense! ${team.name} refuse to back down at ${price}!`;
  }
  if (params.bidCountOnLot % 3 === 0) {
    return `${team.code} is fighting hard for ${params.playerName} — bid rises to ${price}!`;
  }
  return `${team.name} raise the bid to ${price}!`;
}

export function commentaryGoingOnce(
  playerName: string,
  teamCode: TeamCode | null,
  amountLakhs: number,
): string {
  if (teamCode && amountLakhs > 0) {
    return `Going Once... ${formatLakhs(amountLakhs)} with ${FRANCHISE_MAP[teamCode].name}!`;
  }
  return `Going Once... Any opening bids for ${playerName}?`;
}

export function commentaryGoingTwice(
  playerName: string,
  teamCode: TeamCode | null,
  amountLakhs: number,
): string {
  if (teamCode && amountLakhs > 0) {
    return `Going Twice... Final call for ${playerName} at ${formatLakhs(amountLakhs)}!`;
  }
  return `Going Twice... Last chance to open the bidding for ${playerName}!`;
}

export function commentaryPlayerSold(params: {
  playerName: string;
  teamCode: TeamCode;
  finalPriceLakhs: number;
}): string {
  const team = FRANCHISE_MAP[params.teamCode];
  const price = formatLakhs(params.finalPriceLakhs);
  const flair =
    params.finalPriceLakhs >= 1000
      ? ' What a massive purchase!'
      : params.finalPriceLakhs >= 500
        ? ' A marquee signing!'
        : ' Welcome to the squad!';
  return `SOLD! ${params.playerName} goes to ${team.name} for ${price}!${flair}`;
}

export function commentaryPlayerUnsold(playerName: string, roundNumber: number): string {
  return `UNSOLD! ${playerName} goes unsold in Round ${roundNumber} and moves to the Unsold Pool.`;
}

export function commentaryPlayerSkipped(playerName: string): string {
  return `Auctioneer skipped ${playerName} for now. The player can be recalled in a later round.`;
}

export function commentaryBidCorrected(playerName: string, newAmountLakhs: number): string {
  return newAmountLakhs > 0
    ? `Auctioneer corrected the last bid on ${playerName}. Valid highest bid restored to ${formatLakhs(newAmountLakhs)}.`
    : `Auctioneer rolled back the opening bid on ${playerName}. Bidding is open at base price.`;
}

export function commentarySaleUndone(playerName: string, teamCode: TeamCode | null): string {
  return `Auctioneer reversed the sale of ${playerName}${teamCode ? ` (${teamCode})` : ''}. Purse refunded and player returned to the pool.`;
}

export function commentaryRoundReopened(nextRound: number, count: number, singleName?: string): string {
  if (singleName) {
    return `Round ${nextRound}: Auctioneer brings unsold player ${singleName} back into the pool!`;
  }
  return `Accelerated Round ${nextRound} unlocked! ${count} unsold players return for a second chance.`;
}

export function commentaryAuctionPaused(): string {
  return 'Auction paused by the host auctioneer. Countdown clock is frozen.';
}

export function commentaryAuctionResumed(): string {
  return 'Auction resumed! Bidding is live again.';
}

export function commentaryAuctionEnded(soldCount: number): string {
  return `The final gavel falls! Auction complete with ${soldCount} players signed across franchises.`;
}
