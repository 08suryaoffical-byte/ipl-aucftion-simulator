import type { RoomSnapshot } from './types.ts';

export interface GamePhaseDefinition {
  phaseNumber: number;
  key: string;
  shortTitle: string;
  title: string;
  description: string;
  stageGroup: 'PRE_AUCTION' | 'AUCTION' | 'TRADING' | 'SQUAD' | 'RESULTS';
}

export const GAME_PHASES: GamePhaseDefinition[] = [
  {
    phaseNumber: 1,
    key: 'ROOM_CREATION',
    shortTitle: 'Create Room',
    title: 'Phase 1: Room Creation & Rules Setup',
    description: 'Host configures purse, squad limits, player categories, and trading rules.',
    stageGroup: 'PRE_AUCTION',
  },
  {
    phaseNumber: 2,
    key: 'FRANCHISE_SELECTION',
    shortTitle: 'Franchises',
    title: 'Phase 2: Friends Join & Select Franchises',
    description: '2–10 human owners join with room code or WhatsApp link and claim franchises.',
    stageGroup: 'PRE_AUCTION',
  },
  {
    phaseNumber: 3,
    key: 'AUCTION_START',
    shortTitle: 'Auction Start',
    title: 'Phase 3: Auction Launch & Queue Presentation',
    description: 'Host starts the live auction and presents the upcoming player queue.',
    stageGroup: 'AUCTION',
  },
  {
    phaseNumber: 4,
    key: 'LIVE_BIDDING',
    shortTitle: 'Live Bidding',
    title: 'Phase 4: Real-Time Human Bidding Arena',
    description: 'Live countdown bidding, paddle raises, commentary, SFX, and voice calls.',
    stageGroup: 'AUCTION',
  },
  {
    phaseNumber: 5,
    key: 'UNSOLD_ROUND',
    shortTitle: 'Unsold Round',
    title: 'Phase 5: Accelerated & Unsold Player Rounds',
    description: 'Re-open unsold cricketers for second-chance bidding until rosters fill.',
    stageGroup: 'AUCTION',
  },
  {
    phaseNumber: 6,
    key: 'AUCTION_COMPLETE',
    shortTitle: 'Auction Done',
    title: 'Phase 6: Auction Complete & Transition',
    description: 'Hammer falls on the final lot — automatic entry into the Trading Window.',
    stageGroup: 'TRADING',
  },
  {
    phaseNumber: 7,
    key: 'TRADING_WINDOW',
    shortTitle: 'Trade Window',
    title: 'Phase 7: Player Trading Window Open',
    description: 'Franchises negotiate swaps, cash deals, and multi-player exchanges.',
    stageGroup: 'TRADING',
  },
  {
    phaseNumber: 8,
    key: 'TRADE_NEGOTIATIONS',
    shortTitle: 'Negotiations',
    title: 'Phase 8: Live Proposals, Counters & Transfers',
    description: 'Accept, reject, or counter-offer trades with instant atomic roster updates.',
    stageGroup: 'TRADING',
  },
  {
    phaseNumber: 9,
    key: 'SQUAD_MANAGEMENT',
    shortTitle: 'Final Squad',
    title: 'Phase 9: Final Squad Management',
    description: 'Trading closes and owners organize their final roster and substitutes.',
    stageGroup: 'SQUAD',
  },
  {
    phaseNumber: 10,
    key: 'PLAYING_XI_FORMATION',
    shortTitle: 'Playing XI',
    title: 'Phase 10: Playing XI & Field Formation Setup',
    description: 'Pick 11 starters (max 4 overseas), C, VC, WK, Impact Player, and batting order.',
    stageGroup: 'SQUAD',
  },
  {
    phaseNumber: 11,
    key: 'TEAM_REPORTS',
    shortTitle: 'Team Reports',
    title: 'Phase 11: Final Team Reports & Exports',
    description: 'Download high-res team posters, printable PDFs, and WhatsApp lineups.',
    stageGroup: 'RESULTS',
  },
  {
    phaseNumber: 12,
    key: 'CHAMPIONSHIP_COMPARISON',
    shortTitle: 'Comparison',
    title: 'Phase 12: Final Franchise Comparison & Results',
    description: 'Rule-based comparison across batting, bowling, balance, and purse efficiency.',
    stageGroup: 'RESULTS',
  },
];

export function resolveCurrentGamePhase(room: RoomSnapshot): GamePhaseDefinition {
  if (room.status === 'LOBBY') {
    const claimed = room.participants.filter((p) => p.teamCode).length;
    if (claimed < 2) return GAME_PHASES[0];
    return GAME_PHASES[1];
  }

  if (room.status === 'LIVE' || room.status === 'PAUSED') {
    if (room.currentRound > 1) return GAME_PHASES[4];
    if (room.currentPlayer || room.poolStats.sold > 0) return GAME_PHASES[3];
    return GAME_PHASES[2];
  }

  if (room.status === 'TRADING') {
    if (room.trades.length > 0) return GAME_PHASES[7];
    return GAME_PHASES[6];
  }

  if (room.status === 'SQUAD_SELECTION') {
    const confirmedCount = room.playingXis.filter((x) => x.isConfirmed).length;
    const activeTeams = room.participants.filter((p) => p.teamCode).length;
    if (confirmedCount > 0 && confirmedCount >= activeTeams && activeTeams > 0) {
      return GAME_PHASES[10];
    }
    if (room.playingXis.length > 0) return GAME_PHASES[9];
    return GAME_PHASES[8];
  }

  return GAME_PHASES[11];
}
