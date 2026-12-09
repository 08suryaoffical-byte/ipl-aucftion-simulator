import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users } from './schema.ts';

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName: string,
  photoUrl: string | null = null,
) {
  try {
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing.length > 0) {
      return existing[0];
    }

    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName,
        photoUrl,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          photoUrl,
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Failed to synchronize user profile.', { cause: error });
  }
}

export async function updateUserDisplayName(uid: string, displayName: string) {
  try {
    const trimmed = displayName.trim().slice(0, 40);
    if (!trimmed) {
      throw new Error('Display name cannot be empty.');
    }
    const result = await db
      .update(users)
      .set({ displayName: trimmed })
      .where(eq(users.uid, uid))
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database query failed in updateUserDisplayName:', error);
    throw new Error('Failed to update display name.', { cause: error });
  }
}
