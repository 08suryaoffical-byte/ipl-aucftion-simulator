import { asc, count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { players } from './schema.ts';
import {
  ALL_REAL_PLAYERS,
  deriveDetailedCategory,
  type SeedPlayer,
} from '../data/ipl2027Players.ts';
import type {
  CappedStatus,
  DetailedPlayerCategory,
  PlayerRecord,
  PlayerRole,
  PlayerSourceType,
} from '../shared/types.ts';

let seededChecked = false;
let seedingPromise: Promise<void> | null = null;

const VALID_ROLES = new Set<PlayerRole>(['Batsman', 'Bowler', 'All-Rounder', 'Wicketkeeper']);
const VALID_CAPPED = new Set<CappedStatus>(['Capped', 'Uncapped']);
const VALID_DETAILED_CATEGORIES = new Set<DetailedPlayerCategory>([
  'Batsman',
  'Fast Bowler',
  'Spin Bowler',
  'All-Rounder',
  'Wicketkeeper',
  'Wicketkeeper-Batsman',
]);
const VALID_SOURCE_TYPES = new Set<PlayerSourceType>([
  'OFFICIAL_2027_SHORTLIST',
  'VERIFIED_2026_IPL',
  'REAL_DOMESTIC_ELIGIBLE',
  'REAL_OVERSEAS_ELIGIBLE',
]);

export function mapPlayerRow(row: typeof players.$inferSelect): PlayerRecord {
  const role = row.role as PlayerRole;
  const detailedCategory = VALID_DETAILED_CATEGORIES.has(
    row.detailedCategory as DetailedPlayerCategory,
  )
    ? (row.detailedCategory as DetailedPlayerCategory)
    : deriveDetailedCategory(role, row.bowlingStyle, row.basePriceLakhs);

  const sourceType = VALID_SOURCE_TYPES.has(row.sourceType as PlayerSourceType)
    ? (row.sourceType as PlayerSourceType)
    : 'OFFICIAL_2027_SHORTLIST';

  return {
    id: row.id,
    externalCode: row.externalCode,
    name: row.name,
    nationality: row.nationality,
    isOverseas: row.isOverseas,
    role,
    detailedCategory,
    sourceType,
    verificationStatus: row.verificationStatus || 'Official 2027 Shortlist',
    verifiedAge: row.verifiedAge ?? null,
    cappedStatus: row.cappedStatus as CappedStatus,
    battingStyle: row.battingStyle,
    bowlingStyle: row.bowlingStyle,
    basePriceLakhs: row.basePriceLakhs,
    auctionSet: row.auctionSet,
    previousTeam: row.previousTeam,
    imageUrl: row.imageUrl,
  };
}

/**
 * Ensures the full 440 real cricket player pool is present in PostgreSQL.
 * Preserves existing primary key IDs (for existing rooms, bids, and watchlists)
 * while backfilling detailedCategory / sourceType / verificationStatus and inserting
 * any new verified players via idempotent upsert on externalCode.
 */
export async function ensurePlayersSeeded(): Promise<void> {
  if (seededChecked) return;
  if (seedingPromise) return seedingPromise;

  seedingPromise = (async () => {
    try {
      const [{ value }] = await db.select({ value: count() }).from(players);
      const currentCount = Number(value);

      // Check if expanded dataset or detailedCategory backfill is needed
      let needsSync = currentCount < ALL_REAL_PLAYERS.length;
      if (!needsSync && currentCount > 0) {
        const sampleFast = await db
          .select({ detailedCategory: players.detailedCategory })
          .from(players)
          .where(eq(players.externalCode, 'IPL27-003')) // Jasprit Bumrah
          .limit(1);
        if (sampleFast[0] && sampleFast[0].detailedCategory !== 'Fast Bowler') {
          needsSync = true;
        }
      }

      if (needsSync) {
        const chunkSize = 40;
        for (let i = 0; i < ALL_REAL_PLAYERS.length; i += chunkSize) {
          const chunk = ALL_REAL_PLAYERS.slice(i, i + chunkSize);
          for (const p of chunk as SeedPlayer[]) {
            await db
              .insert(players)
              .values({
                externalCode: p.externalCode,
                name: p.name,
                nationality: p.nationality,
                isOverseas: p.isOverseas,
                role: p.role,
                detailedCategory: p.detailedCategory,
                sourceType: p.sourceType,
                verificationStatus: p.verificationStatus,
                verifiedAge: p.verifiedAge ?? null,
                cappedStatus: p.cappedStatus,
                battingStyle: p.battingStyle,
                bowlingStyle: p.bowlingStyle,
                basePriceLakhs: p.basePriceLakhs,
                auctionSet: p.auctionSet,
                previousTeam: p.previousTeam,
                imageUrl: p.imageUrl ?? null,
                isActive: true,
              })
              .onConflictDoUpdate({
                target: players.externalCode,
                set: {
                  detailedCategory: p.detailedCategory,
                  sourceType: p.sourceType,
                  verificationStatus: p.verificationStatus,
                },
              });
          }
        }
      }

      seededChecked = true;
    } catch (error) {
      console.error('Failed to seed players database:', error);
      throw new Error('Failed to initialize player database.', { cause: error });
    } finally {
      seedingPromise = null;
    }
  })();

  return seedingPromise;
}

export async function getAllActivePlayers(): Promise<PlayerRecord[]> {
  await ensurePlayersSeeded();
  try {
    const rows = await db
      .select()
      .from(players)
      .where(eq(players.isActive, true))
      .orderBy(asc(players.id));
    return rows.map(mapPlayerRow);
  } catch (error) {
    console.error('Database query failed in getAllActivePlayers:', error);
    throw new Error('Failed to load player database.', { cause: error });
  }
}

export interface ImportedPlayerInput {
  externalCode?: string;
  name: string;
  nationality: string;
  role: string;
  detailedCategory?: string;
  sourceType?: string;
  verificationStatus?: string;
  verifiedAge?: number | null;
  cappedStatus?: string;
  battingStyle?: string;
  bowlingStyle?: string;
  basePriceLakhs: number;
  auctionSet?: string;
  previousTeam?: string;
  imageUrl?: string | null;
}

function sanitizeImageUrl(url: string | null | undefined): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed.slice(0, 500);
    }
    return null;
  } catch {
    return null;
  }
}

export async function importPlayersDataset(
  inputs: ImportedPlayerInput[],
): Promise<{ imported: number; skipped: number }> {
  await ensurePlayersSeeded();

  if (!Array.isArray(inputs) || inputs.length === 0) {
    throw new Error('Import payload must contain at least one player record.');
  }
  if (inputs.length > 1000) {
    throw new Error('Import limit exceeded (maximum 1,000 player records per upload).');
  }

  let imported = 0;
  let skipped = 0;

  try {
    for (let i = 0; i < inputs.length; i++) {
      const item = inputs[i];
      const name = String(item.name || '').trim().slice(0, 100);
      const nationality = String(item.nationality || '').trim().slice(0, 60);
      const role = String(item.role || '').trim() as PlayerRole;
      const cappedStatus = (String(item.cappedStatus || 'Uncapped').trim() || 'Uncapped') as CappedStatus;
      const basePriceLakhs = Math.round(Number(item.basePriceLakhs));

      if (
        !name ||
        !nationality ||
        !VALID_ROLES.has(role) ||
        !VALID_CAPPED.has(cappedStatus) ||
        !Number.isFinite(basePriceLakhs) ||
        basePriceLakhs < 10 ||
        basePriceLakhs > 2000
      ) {
        skipped++;
        continue;
      }

      const externalCode =
        String(item.externalCode || '').trim().slice(0, 40) ||
        `IMP-${name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 14)}-${i + 1}`;

      const isOverseas = nationality.toLowerCase() !== 'india';
      const battingStyle = String(item.battingStyle || 'Right-Hand Bat').trim().slice(0, 50);
      const bowlingStyle = String(item.bowlingStyle || 'None').trim().slice(0, 60);
      const auctionSet = String(item.auctionSet || 'IMP - Imported Set').trim().slice(0, 60);
      const previousTeam = String(item.previousTeam || '—').trim().slice(0, 20);
      const imageUrl = sanitizeImageUrl(item.imageUrl);

      const rawDetailed = String(item.detailedCategory || '').trim() as DetailedPlayerCategory;
      const detailedCategory = VALID_DETAILED_CATEGORIES.has(rawDetailed)
        ? rawDetailed
        : deriveDetailedCategory(role, bowlingStyle, basePriceLakhs);

      const rawSource = String(item.sourceType || '').trim() as PlayerSourceType;
      const sourceType: PlayerSourceType = VALID_SOURCE_TYPES.has(rawSource)
        ? rawSource
        : isOverseas
          ? 'REAL_OVERSEAS_ELIGIBLE'
          : 'REAL_DOMESTIC_ELIGIBLE';

      const verificationStatus = String(
        item.verificationStatus || 'Admin Imported Dataset',
      )
        .trim()
        .slice(0, 60);

      const verifiedAge =
        item.verifiedAge !== undefined &&
        item.verifiedAge !== null &&
        Number.isInteger(Number(item.verifiedAge)) &&
        Number(item.verifiedAge) >= 14 &&
        Number(item.verifiedAge) <= 55
          ? Number(item.verifiedAge)
          : null;

      await db
        .insert(players)
        .values({
          externalCode,
          name,
          nationality,
          isOverseas,
          role,
          detailedCategory,
          sourceType,
          verificationStatus,
          verifiedAge,
          cappedStatus,
          battingStyle,
          bowlingStyle,
          basePriceLakhs,
          auctionSet,
          previousTeam,
          imageUrl,
          isActive: true,
        })
        .onConflictDoUpdate({
          target: players.externalCode,
          set: {
            name,
            nationality,
            isOverseas,
            role,
            detailedCategory,
            sourceType,
            verificationStatus,
            verifiedAge,
            cappedStatus,
            battingStyle,
            bowlingStyle,
            basePriceLakhs,
            auctionSet,
            previousTeam,
            imageUrl,
            isActive: true,
          },
        });

      imported++;
    }

    return { imported, skipped };
  } catch (error) {
    console.error('Database error during importPlayersDataset:', error);
    throw new Error('Failed to import player database.', { cause: error });
  }
}
