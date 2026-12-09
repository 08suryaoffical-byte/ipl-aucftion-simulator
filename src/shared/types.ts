import type { TeamCode } from './franchises.ts';

export type PlayerRole = 'Batsman' | 'Bowler' | 'All-Rounder' | 'Wicketkeeper';
export type DetailedPlayerCategory =
  | 'Batsman'
  | 'Fast Bowler'
  | 'Spin Bowler'
  | 'All-Rounder'
  | 'Wicketkeeper'
  | 'Wicketkeeper-Batsman';

export type PlayerSourceType =
  | 'OFFICIAL_2027_SHORTLIST'
  | 'VERIFIED_2026_IPL'
  | 'REAL_DOMESTIC_ELIGIBLE'
  | 'REAL_OVERSEAS_ELIGIBLE';

export type CappedStatus = 'Capped' | 'Uncapped';
export type RoomStatus =
  | 'LOBBY'
  | 'LIVE'
  | 'PAUSED'
  | 'TRADING'
  | 'SQUAD_SELECTION'
  | 'COMPLETED';
export type TeamAssignmentMode = 'SELF_SELECT' | 'HOST_ASSIGN';
export type IncrementMode = 'SLAB' | 'FIXED';
export type SelectionOrderMode = 'SET_PRIORITY' | 'BASE_PRICE_DESC' | 'ROLE_GROUPED' | 'CUSTOM';
export type RoomPlayerStatus = 'PENDING' | 'ON_BLOCK' | 'SOLD' | 'UNSOLD' | 'SKIPPED';

export type TradeType =
  | 'PLAYER_FOR_PLAYER'
  | 'PLAYER_PLUS_CASH'
  | 'MULTI_PLAYER'
  | 'PLAYER_PURCHASE'
  | 'CUSTOM';

export type TradeStatus =
  | 'PENDING'
  | 'AWAITING_HOST'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'COUNTERED'
  | 'CANCELLED';

export type FormationLayoutId = 'CLASSIC_T20' | 'ATTACKING_FIELD' | 'BALANCED_XI';

export type AuctionEventType =
  | 'AUCTION_STARTED'
  | 'PLAYER_PRESENTED'
  | 'BID_PLACED'
  | 'PLAYER_PASSED'
  | 'GOING_ONCE'
  | 'GOING_TWICE'
  | 'PLAYER_SOLD'
  | 'PLAYER_UNSOLD'
  | 'PLAYER_SKIPPED'
  | 'BID_CORRECTED'
  | 'SALE_UNDONE'
  | 'ROUND_REOPENED'
  | 'AUCTION_PAUSED'
  | 'AUCTION_RESUMED'
  | 'AUCTION_ENDED'
  | 'SETTINGS_UPDATED'
  | 'QUEUE_REORDERED'
  | 'TRADING_OPENED'
  | 'TRADE_PROPOSED'
  | 'TRADE_COMPLETED'
  | 'TRADE_REJECTED'
  | 'TRADING_CLOSED'
  | 'SQUAD_SELECTION_OPENED'
  | 'XI_CONFIRMED';

export interface PlayerRecord {
  id: number;
  externalCode: string;
  name: string;
  nationality: string;
  isOverseas: boolean;
  role: PlayerRole;
  detailedCategory: DetailedPlayerCategory;
  sourceType: PlayerSourceType;
  verificationStatus: string;
  verifiedAge: number | null;
  cappedStatus: CappedStatus;
  battingStyle: string;
  bowlingStyle: string;
  basePriceLakhs: number;
  auctionSet: string;
  previousTeam: string;
  imageUrl: string | null;
}

export interface RoomRulesConfig {
  startingPurseLakhs: number;
  maxSquadSize: number;
  minSquadSize: number;
  maxOverseas: number;
  minIndian: number;
  countdownSeconds: number;
  incrementMode: IncrementMode;
  fixedIncrementLakhs: number;
  minBasePriceLakhs: number;
  selectionOrderMode: SelectionOrderMode;
  enabledRoles: PlayerRole[];
  enabledCategories: DetailedPlayerCategory[];
  teamAssignmentMode: TeamAssignmentMode;
  tradingDurationMinutes: number;
  maxTradesPerTeam: number;
  allowCashTrades: boolean;
  allowMultiPlayerTrades: boolean;
  requireHostTradeApproval: boolean;
}

export interface SquadPlayer {
  playerId: number;
  name: string;
  nationality: string;
  isOverseas: boolean;
  role: PlayerRole;
  detailedCategory: DetailedPlayerCategory;
  sourceType: PlayerSourceType;
  cappedStatus: CappedStatus;
  battingStyle: string;
  bowlingStyle: string;
  basePriceLakhs: number;
  soldPriceLakhs: number;
  auctionSet: string;
  soldAt: string | null;
}

export interface ParticipantState {
  id: number;
  userUid: string;
  displayName: string;
  teamCode: TeamCode | null;
  isReady: boolean;
  isHost: boolean;
  isSpectator: boolean;
  isChatMuted: boolean;
  isOnline: boolean;
  remainingPurseLakhs: number;
  spentPurseLakhs: number;
  auctionSpentLakhs: number;
  tradeCashNetLakhs: number;
  hasPassedCurrent: boolean;
  squad: SquadPlayer[];
  totalPlayers: number;
  overseasCount: number;
  indianCount: number;
  roleCounts: Record<PlayerRole, number>;
}

export interface BidEntry {
  id: number;
  playerId: number;
  playerName?: string;
  bidderUid: string;
  bidderName: string;
  teamCode: TeamCode;
  amountLakhs: number;
  roundNumber: number;
  isCorrected: boolean;
  createdAt: string;
}

export interface ChatMessageEntry {
  id: number;
  senderUid: string | null;
  senderName: string;
  teamCode: TeamCode | null;
  isSpectator: boolean;
  isSystem: boolean;
  message: string;
  isDeleted: boolean;
  createdAt: string;
}

export interface AuctionEventEntry {
  id: number;
  eventType: AuctionEventType;
  roundNumber: number;
  lotNumber: number;
  playerId: number | null;
  playerName: string | null;
  teamCode: TeamCode | null;
  actorName: string | null;
  amountLakhs: number | null;
  commentary: string;
  createdAt: string;
}

export interface SettingsChangeEntry {
  id: number;
  changedByUid: string;
  changedByName: string;
  summary: string;
  changesJson: Record<string, { from: unknown; to: unknown }>;
  warningAcknowledged: boolean;
  createdAt: string;
}

export interface TradeProposalEntry {
  id: number;
  tradeType: TradeType;
  fromTeamCode: TeamCode;
  fromUid: string;
  fromOwnerName: string;
  toTeamCode: TeamCode;
  toUid: string;
  toOwnerName: string;
  offeredPlayerIds: number[];
  requestedPlayerIds: number[];
  offeredPlayers: Array<{
    playerId: number;
    name: string;
    role: PlayerRole;
    nationality: string;
    isOverseas: boolean;
    soldPriceLakhs: number;
  }>;
  requestedPlayers: Array<{
    playerId: number;
    name: string;
    role: PlayerRole;
    nationality: string;
    isOverseas: boolean;
    soldPriceLakhs: number;
  }>;
  cashFromProposerLakhs: number;
  cashFromReceiverLakhs: number;
  message: string;
  status: TradeStatus;
  parentTradeId: number | null;
  executedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PlayingXiConfig {
  id?: number;
  teamCode: TeamCode;
  ownerUid: string;
  playingXiPlayerIds: number[];
  battingOrderRoles: Record<string, string>;
  substitutePlayerIds: number[];
  captainPlayerId: number | null;
  viceCaptainPlayerId: number | null;
  wicketkeeperPlayerId: number | null;
  impactPlayerId: number | null;
  formationLayout: FormationLayoutId;
  isConfirmed: boolean;
  confirmedAt: string | null;
  updatedAt: string;
}

export interface WatchlistEntry {
  id: number;
  playerId: number;
  note: string;
  createdAt: string;
  updatedAt: string;
  player: PlayerRecord;
}

export interface RoomPlayerItem {
  stateId: number;
  player: PlayerRecord;
  status: RoomPlayerStatus;
  soldToTeamCode: TeamCode | null;
  soldPriceLakhs: number | null;
  lotOrder: number;
  roundNumber: number;
  soldAt: string | null;
}

export interface AuctionOutcomeBanner {
  type: 'SOLD' | 'UNSOLD';
  playerName: string;
  playerRole: PlayerRole;
  nationality: string;
  teamCode?: TeamCode;
  finalPriceLakhs?: number;
  timestamp: number;
}

export interface RoomNotificationBanner {
  id: string;
  kind: 'SETTINGS' | 'TRADE' | 'PHASE' | 'QUEUE';
  title: string;
  message: string;
  targetTeamCode?: TeamCode | null;
  createdAt: string;
}

export interface RoomSnapshot {
  id: number;
  code: string;
  name: string;
  hostUid: string;
  status: RoomStatus;
  rules: RoomRulesConfig;
  currentPlayer: PlayerRecord | null;
  currentLotNumber: number;
  currentRound: number;
  currentBidLakhs: number;
  currentHighestTeamCode: TeamCode | null;
  currentHighestBidderUid: string | null;
  nextBidLakhs: number | null;
  timerEndsAt: string | null;
  tradingEndsAt: string | null;
  remainingMsOnPause: number | null;
  serverTime: string;
  participants: ParticipantState[];
  spectators: ParticipantState[];
  currentPlayerBids: BidEntry[];
  recentActivity: BidEntry[];
  commentaryFeed: AuctionEventEntry[];
  chatMessages: ChatMessageEntry[];
  settingsHistory: SettingsChangeEntry[];
  trades: TradeProposalEntry[];
  playingXis: PlayingXiConfig[];
  poolStats: {
    total: number;
    pending: number;
    sold: number;
    unsold: number;
    skipped: number;
  };
  playerPool: RoomPlayerItem[];
  lastOutcome: AuctionOutcomeBanner | null;
  createdAt: string;
}

export interface RoomSummary {
  id: number;
  code: string;
  name: string;
  status: RoomStatus;
  isHost: boolean;
  isSpectator: boolean;
  myTeamCode: TeamCode | null;
  participantCount: number;
  soldCount: number;
  startingPurseLakhs: number;
  createdAt: string;
}
