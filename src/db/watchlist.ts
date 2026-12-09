import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { players, playerWatchlists } from './schema.ts';
import { ensurePlayersSeeded, mapPlayerRow } from './players.ts';
import type { WatchlistEntry } from '../shared/types.ts';

export async function getUserWatchlist(userUid: string): Promise<WatchlistEntry[]> {
  await ensurePlayersSeeded();
  try {
    const rows = await db
      .select({
        watchlist: playerWatchlists,
        player: players,
      })
      .from(playerWatchlists)
      .innerJoin(players, eq(playerWatchlists.playerId, players.id))
      .where(eq(playerWatchlists.userUid, userUid))
      .orderBy(desc(playerWatchlists.updatedAt));

    return rows.map(({ watchlist, player }) => ({
      id: watchlist.id,
      playerId: watchlist.playerId,
      note: watchlist.note,
      createdAt: watchlist.createdAt.toISOString(),
      updatedAt: watchlist.updatedAt.toISOString(),
      player: mapPlayerRow(player),
    }));
  } catch (error) {
    console.error('Database error in getUserWatchlist:', error);
    throw new Error('Failed to load your player watchlist.', { cause: error });
  }
}

export async function upsertWatchlistPlayer(
  userUid: string,
  playerId: number,
  note = '',
): Promise<WatchlistEntry> {
  await ensurePlayersSeeded();
  const cleanNote = String(note ?? '').trim().slice(0, 500);

  try {
    const [playerRow] = await db
      .select()
      .from(players)
      .where(eq(players.id, playerId))
      .limit(1);

    if (!playerRow) {
      throw new Error('Player not found.');
    }

    const [saved] = await db
      .insert(playerWatchlists)
      .values({
        userUid,
        playerId,
        note: cleanNote,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [playerWatchlists.userUid, playerWatchlists.playerId],
        set: {
          note: cleanNote,
          updatedAt: new Date(),
        },
      })
      .returning();

    return {
      id: saved.id,
      playerId: saved.playerId,
      note: saved.note,
      createdAt: saved.createdAt.toISOString(),
      updatedAt: saved.updatedAt.toISOString(),
      player: mapPlayerRow(playerRow),
    };
  } catch (error) {
    console.error('Database error in upsertWatchlistPlayer:', error);
    throw new Error('Failed to update player watchlist.', { cause: error });
  }
}

export async function removeWatchlistPlayer(userUid: string, playerId: number): Promise<void> {
  try {
    await db
      .delete(playerWatchlists)
      .where(and(eq(playerWatchlists.userUid, userUid), eq(playerWatchlists.playerId, playerId)));
  } catch (error) {
    console.error('Database error in removeWatchlistPlayer:', error);
    throw new Error('Failed to remove player from watchlist.', { cause: error });
  }
}
