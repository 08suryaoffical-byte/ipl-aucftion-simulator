import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  uid: text('uid').primaryKey(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull(),
  photoUrl: text('photo_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const players = pgTable('players', {
  id: serial('id').primaryKey(),
  externalCode: text('external_code').notNull().unique(),
  name: text('name').notNull(),
  nationality: text('nationality').notNull(),
  isOverseas: boolean('is_overseas').notNull().default(false),
  role: text('role').notNull(), // 'Batsman' | 'Bowler' | 'All-Rounder' | 'Wicketkeeper'
  detailedCategory: text('detailed_category').notNull().default('Batsman'), // 'Batsman' | 'Fast Bowler' | 'Spin Bowler' | 'All-Rounder' | 'Wicketkeeper' | 'Wicketkeeper-Batsman'
  sourceType: text('source_type').notNull().default('OFFICIAL_2027_SHORTLIST'), // 'OFFICIAL_2027_SHORTLIST' | 'VERIFIED_2026_IPL' | 'REAL_DOMESTIC_ELIGIBLE' | 'REAL_OVERSEAS_ELIGIBLE'
  verificationStatus: text('verification_status').notNull().default('Official 2027 Shortlist'),
  verifiedAge: integer('verified_age'),
  cappedStatus: text('capped_status').notNull(), // 'Capped' | 'Uncapped'
  battingStyle: text('batting_style').notNull(),
  bowlingStyle: text('bowling_style').notNull().default('None'),
  basePriceLakhs: integer('base_price_lakhs').notNull(),
  auctionSet: text('auction_set').notNull(),
  previousTeam: text('previous_team').notNull().default('—'),
  imageUrl: text('image_url'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auctionRooms = pgTable('auction_rooms', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  hostUid: text('host_uid')
    .notNull()
    .references(() => users.uid),
  status: text('status').notNull().default('LOBBY'), // 'LOBBY' | 'LIVE' | 'PAUSED' | 'TRADING' | 'SQUAD_SELECTION' | 'COMPLETED'
  teamAssignmentMode: text('team_assignment_mode').notNull().default('SELF_SELECT'), // 'SELF_SELECT' | 'HOST_ASSIGN'
  startingPurseLakhs: integer('starting_purse_lakhs').notNull().default(12500), // ₹125 Cr
  maxSquadSize: integer('max_squad_size').notNull().default(25),
  minSquadSize: integer('min_squad_size').notNull().default(18),
  maxOverseas: integer('max_overseas').notNull().default(8),
  minIndian: integer('min_indian').notNull().default(12),
  countdownSeconds: integer('countdown_seconds').notNull().default(15),
  incrementMode: text('increment_mode').notNull().default('SLAB'), // 'SLAB' | 'FIXED'
  fixedIncrementLakhs: integer('fixed_increment_lakhs').notNull().default(25),
  minBasePriceLakhs: integer('min_base_price_lakhs').notNull().default(20),
  selectionOrderMode: text('selection_order_mode').notNull().default('SET_PRIORITY'), // 'SET_PRIORITY' | 'BASE_PRICE_DESC' | 'ROLE_GROUPED' | 'CUSTOM'
  enabledRoles: jsonb('enabled_roles')
    .$type<string[]>()
    .notNull()
    .default(['Batsman', 'Bowler', 'All-Rounder', 'Wicketkeeper']),
  enabledCategories: jsonb('enabled_categories')
    .$type<string[]>()
    .notNull()
    .default([
      'Batsman',
      'Fast Bowler',
      'Spin Bowler',
      'All-Rounder',
      'Wicketkeeper',
      'Wicketkeeper-Batsman',
    ]),
  tradingDurationMinutes: integer('trading_duration_minutes').notNull().default(15),
  tradingEndsAt: timestamp('trading_ends_at'),
  maxTradesPerTeam: integer('max_trades_per_team').notNull().default(5),
  allowCashTrades: boolean('allow_cash_trades').notNull().default(true),
  allowMultiPlayerTrades: boolean('allow_multi_player_trades').notNull().default(true),
  requireHostTradeApproval: boolean('require_host_trade_approval').notNull().default(false),
  currentPlayerId: integer('current_player_id').references(() => players.id),
  currentLotNumber: integer('current_lot_number').notNull().default(0),
  currentRound: integer('current_round').notNull().default(1),
  currentBidLakhs: integer('current_bid_lakhs').notNull().default(0),
  currentHighestTeamCode: text('current_highest_team_code'),
  currentHighestBidderUid: text('current_highest_bidder_uid').references(() => users.uid),
  timerEndsAt: timestamp('timer_ends_at'),
  remainingMsOnPause: integer('remaining_ms_on_pause'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const roomParticipants = pgTable(
  'room_participants',
  {
    id: serial('id').primaryKey(),
    roomId: integer('room_id')
      .notNull()
      .references(() => auctionRooms.id, { onDelete: 'cascade' }),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid),
    displayName: text('display_name').notNull(),
    teamCode: text('team_code'),
    isReady: boolean('is_ready').notNull().default(false),
    isHost: boolean('is_host').notNull().default(false),
    isSpectator: boolean('is_spectator').notNull().default(false),
    isChatMuted: boolean('is_chat_muted').notNull().default(false),
    remainingPurseLakhs: integer('remaining_purse_lakhs').notNull().default(12500),
    tradeCashNetLakhs: integer('trade_cash_net_lakhs').notNull().default(0),
    hasPassedCurrent: boolean('has_passed_current').notNull().default(false),
    joinedAt: timestamp('joined_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('room_participants_room_user_idx').on(table.roomId, table.userUid),
  ],
);

export const roomPlayerStates = pgTable(
  'room_player_states',
  {
    id: serial('id').primaryKey(),
    roomId: integer('room_id')
      .notNull()
      .references(() => auctionRooms.id, { onDelete: 'cascade' }),
    playerId: integer('player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('PENDING'), // 'PENDING' | 'ON_BLOCK' | 'SOLD' | 'UNSOLD' | 'SKIPPED'
    soldToTeamCode: text('sold_to_team_code'),
    soldToUid: text('sold_to_uid').references(() => users.uid),
    soldPriceLakhs: integer('sold_price_lakhs'),
    lotOrder: integer('lot_order').notNull().default(0),
    roundNumber: integer('round_number').notNull().default(1),
    soldAt: timestamp('sold_at'),
  },
  (table) => [
    uniqueIndex('room_player_states_room_player_idx').on(table.roomId, table.playerId),
  ],
);

export const bids = pgTable('bids', {
  id: serial('id').primaryKey(),
  roomId: integer('room_id')
    .notNull()
    .references(() => auctionRooms.id, { onDelete: 'cascade' }),
  playerId: integer('player_id')
    .notNull()
    .references(() => players.id, { onDelete: 'cascade' }),
  bidderUid: text('bidder_uid')
    .notNull()
    .references(() => users.uid),
  bidderName: text('bidder_name').notNull(),
  teamCode: text('team_code').notNull(),
  amountLakhs: integer('amount_lakhs').notNull(),
  roundNumber: integer('round_number').notNull().default(1),
  isCorrected: boolean('is_corrected').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const roomChatMessages = pgTable('room_chat_messages', {
  id: serial('id').primaryKey(),
  roomId: integer('room_id')
    .notNull()
    .references(() => auctionRooms.id, { onDelete: 'cascade' }),
  senderUid: text('sender_uid').references(() => users.uid),
  senderName: text('sender_name').notNull(),
  teamCode: text('team_code'),
  isSpectator: boolean('is_spectator').notNull().default(false),
  isSystem: boolean('is_system').notNull().default(false),
  message: text('message').notNull(),
  isDeleted: boolean('is_deleted').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auctionEvents = pgTable('auction_events', {
  id: serial('id').primaryKey(),
  roomId: integer('room_id')
    .notNull()
    .references(() => auctionRooms.id, { onDelete: 'cascade' }),
  eventType: text('event_type').notNull(),
  roundNumber: integer('round_number').notNull().default(1),
  lotNumber: integer('lot_number').notNull().default(0),
  playerId: integer('player_id').references(() => players.id, { onDelete: 'set null' }),
  playerName: text('player_name'),
  teamCode: text('team_code'),
  actorName: text('actor_name'),
  amountLakhs: integer('amount_lakhs'),
  commentary: text('commentary').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const playerWatchlists = pgTable(
  'player_watchlists',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    playerId: integer('player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    note: text('note').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('player_watchlists_user_player_idx').on(table.userUid, table.playerId),
  ],
);

export const roomSettingsHistory = pgTable('room_settings_history', {
  id: serial('id').primaryKey(),
  roomId: integer('room_id')
    .notNull()
    .references(() => auctionRooms.id, { onDelete: 'cascade' }),
  changedByUid: text('changed_by_uid')
    .notNull()
    .references(() => users.uid),
  changedByName: text('changed_by_name').notNull(),
  summary: text('summary').notNull(),
  changesJson: jsonb('changes_json').$type<Record<string, { from: unknown; to: unknown }>>().notNull(),
  warningAcknowledged: boolean('warning_acknowledged').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const roomTrades = pgTable('room_trades', {
  id: serial('id').primaryKey(),
  roomId: integer('room_id')
    .notNull()
    .references(() => auctionRooms.id, { onDelete: 'cascade' }),
  tradeType: text('trade_type').notNull().default('PLAYER_FOR_PLAYER'), // 'PLAYER_FOR_PLAYER' | 'PLAYER_PLUS_CASH' | 'MULTI_PLAYER' | 'PLAYER_PURCHASE' | 'CUSTOM'
  fromTeamCode: text('from_team_code').notNull(),
  fromUid: text('from_uid')
    .notNull()
    .references(() => users.uid),
  toTeamCode: text('to_team_code').notNull(),
  toUid: text('to_uid')
    .notNull()
    .references(() => users.uid),
  offeredPlayerIds: jsonb('offered_player_ids').$type<number[]>().notNull().default([]),
  requestedPlayerIds: jsonb('requested_player_ids').$type<number[]>().notNull().default([]),
  cashFromProposerLakhs: integer('cash_from_proposer_lakhs').notNull().default(0),
  cashFromReceiverLakhs: integer('cash_from_receiver_lakhs').notNull().default(0),
  message: text('message').notNull().default(''),
  status: text('status').notNull().default('PENDING'), // 'PENDING' | 'AWAITING_HOST' | 'ACCEPTED' | 'REJECTED' | 'COUNTERED' | 'CANCELLED'
  parentTradeId: integer('parent_trade_id'),
  executedAt: timestamp('executed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const franchisePlayingXis = pgTable(
  'franchise_playing_xis',
  {
    id: serial('id').primaryKey(),
    roomId: integer('room_id')
      .notNull()
      .references(() => auctionRooms.id, { onDelete: 'cascade' }),
    teamCode: text('team_code').notNull(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid),
    playingXiPlayerIds: jsonb('playing_xi_player_ids').$type<number[]>().notNull().default([]),
    battingOrderRoles: jsonb('batting_order_roles').$type<Record<string, string>>().notNull().default({}),
    substitutePlayerIds: jsonb('substitute_player_ids').$type<number[]>().notNull().default([]),
    captainPlayerId: integer('captain_player_id'),
    viceCaptainPlayerId: integer('vice_captain_player_id'),
    wicketkeeperPlayerId: integer('wicketkeeper_player_id'),
    impactPlayerId: integer('impact_player_id'),
    formationLayout: text('formation_layout').notNull().default('CLASSIC_T20'),
    isConfirmed: boolean('is_confirmed').notNull().default(false),
    confirmedAt: timestamp('confirmed_at'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('franchise_playing_xis_room_team_idx').on(table.roomId, table.teamCode),
  ],
);

export const usersRelations = relations(users, ({ many }) => ({
  hostedRooms: many(auctionRooms),
  participations: many(roomParticipants),
  watchlist: many(playerWatchlists),
}));

export const auctionRoomsRelations = relations(auctionRooms, ({ one, many }) => ({
  host: one(users, {
    fields: [auctionRooms.hostUid],
    references: [users.uid],
  }),
  participants: many(roomParticipants),
  playerStates: many(roomPlayerStates),
  bids: many(bids),
  chatMessages: many(roomChatMessages),
  events: many(auctionEvents),
  settingsHistory: many(roomSettingsHistory),
  trades: many(roomTrades),
  playingXis: many(franchisePlayingXis),
}));

export const roomParticipantsRelations = relations(roomParticipants, ({ one }) => ({
  room: one(auctionRooms, {
    fields: [roomParticipants.roomId],
    references: [auctionRooms.id],
  }),
  user: one(users, {
    fields: [roomParticipants.userUid],
    references: [users.uid],
  }),
}));

export const roomPlayerStatesRelations = relations(roomPlayerStates, ({ one }) => ({
  room: one(auctionRooms, {
    fields: [roomPlayerStates.roomId],
    references: [auctionRooms.id],
  }),
  player: one(players, {
    fields: [roomPlayerStates.playerId],
    references: [players.id],
  }),
}));

export const bidsRelations = relations(bids, ({ one }) => ({
  room: one(auctionRooms, {
    fields: [bids.roomId],
    references: [auctionRooms.id],
  }),
  player: one(players, {
    fields: [bids.playerId],
    references: [players.id],
  }),
}));

export const roomChatMessagesRelations = relations(roomChatMessages, ({ one }) => ({
  room: one(auctionRooms, {
    fields: [roomChatMessages.roomId],
    references: [auctionRooms.id],
  }),
}));

export const auctionEventsRelations = relations(auctionEvents, ({ one }) => ({
  room: one(auctionRooms, {
    fields: [auctionEvents.roomId],
    references: [auctionRooms.id],
  }),
  player: one(players, {
    fields: [auctionEvents.playerId],
    references: [players.id],
  }),
}));

export const playerWatchlistsRelations = relations(playerWatchlists, ({ one }) => ({
  user: one(users, {
    fields: [playerWatchlists.userUid],
    references: [users.uid],
  }),
  player: one(players, {
    fields: [playerWatchlists.playerId],
    references: [players.id],
  }),
}));

export const roomSettingsHistoryRelations = relations(roomSettingsHistory, ({ one }) => ({
  room: one(auctionRooms, {
    fields: [roomSettingsHistory.roomId],
    references: [auctionRooms.id],
  }),
}));

export const roomTradesRelations = relations(roomTrades, ({ one }) => ({
  room: one(auctionRooms, {
    fields: [roomTrades.roomId],
    references: [auctionRooms.id],
  }),
}));

export const franchisePlayingXisRelations = relations(franchisePlayingXis, ({ one }) => ({
  room: one(auctionRooms, {
    fields: [franchisePlayingXis.roomId],
    references: [auctionRooms.id],
  }),
}));
