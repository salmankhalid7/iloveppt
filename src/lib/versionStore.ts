import "server-only";
import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { deckVersions } from "@/db/schema";
import type { Slide } from "@/slides/schema";

/**
 * Version history (PLAN.md §5 deck_versions). Each row is a full copy of the
 * slides at one moment:
 * - "ai_generate": the deck as the AI made it
 * - "ai_edit": the deck just before an AI edit was applied
 * - "restore": the deck just before an older version was restored
 * - "manual": a checkpoint while editing by hand, at most every CHECKPOINT_MS
 *
 * Session-free (no Clerk), so the worker can use it too; every query is
 * scoped by the stored owner id. Owned reads are in src/lib/versions.ts.
 */
export const VERSION_REASONS = ["ai_generate", "ai_edit", "manual", "restore"] as const;
export type VersionReason = (typeof VERSION_REASONS)[number];

export const CHECKPOINT_MS = 10 * 60 * 1000;
/** Oldest versions beyond this are dropped (the "as generated" one is kept). */
export const MAX_VERSIONS = 50;

export interface VersionSummary {
  id: string;
  reason: VersionReason;
  createdAt: string;
  slideCount: number;
  /** Title of the first slide, to recognise the version by. */
  firstTitle: string;
}

/** The caller has already checked that userId owns deckId (also used by the worker). */
export async function insertVersion(userId: string, deckId: string, slides: Slide[], reason: VersionReason): Promise<void> {
  const db = getDb();
  await db.insert(deckVersions).values({ deckId, userId, slides, reason });

  const [{ n }] = await db
    .select({ n: count() })
    .from(deckVersions)
    .where(and(eq(deckVersions.deckId, deckId), eq(deckVersions.userId, userId)));
  if (n <= MAX_VERSIONS) return;
  const oldest = await db
    .select({ id: deckVersions.id, reason: deckVersions.reason })
    .from(deckVersions)
    .where(and(eq(deckVersions.deckId, deckId), eq(deckVersions.userId, userId)))
    .orderBy(asc(deckVersions.createdAt))
    .limit(n - MAX_VERSIONS + 1);
  const drop = oldest.filter((v) => v.reason !== "ai_generate").slice(0, n - MAX_VERSIONS).map((v) => v.id);
  if (drop.length) await db.delete(deckVersions).where(and(eq(deckVersions.userId, userId), inArray(deckVersions.id, drop)));
}

/** Store `previous` as a checkpoint if the newest version is older than CHECKPOINT_MS. */
export async function checkpointIfDue(userId: string, deckId: string, previous: Slide[], now = new Date()): Promise<boolean> {
  const [latest] = await getDb()
    .select({ createdAt: deckVersions.createdAt })
    .from(deckVersions)
    .where(and(eq(deckVersions.deckId, deckId), eq(deckVersions.userId, userId)))
    .orderBy(desc(deckVersions.createdAt))
    .limit(1);
  if (latest && now.getTime() - latest.createdAt.getTime() < CHECKPOINT_MS) return false;
  await insertVersion(userId, deckId, previous, "manual");
  return true;
}

