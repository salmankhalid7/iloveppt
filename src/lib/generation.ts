import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { decks } from "@/db/schema";
import {
  GenerationStateSchema,
  isStale,
  STALE_AFTER_MS,
  type GenerationState,
  type GenerationStore,
} from "@/ai/generateDeck";
import type { Brief } from "@/ai/outline";
import { deckIdSchema, ensureUserRow, requireUserId } from "@/lib/auth";
import { getOwnedSourceDoc } from "@/lib/sources";
import { SlidesSchema } from "@/slides/schema";

/** A problem the user can fix; `message` is safe to show. */
export class GenerationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GenerationError";
  }
}

export function aiConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

/**
 * Create a "generating" deck for the signed-in user and return what the
 * pipeline needs. Checks: AI is configured, the source document is theirs,
 * and they have no other deck generating (a simple per-user rate limit).
 */
export async function startGeneration(brief: Brief): Promise<{ userId: string; deckId: string; sourceText: string }> {
  if (!aiConfigured()) {
    throw new GenerationError("AI generation isn't set up yet: add ANTHROPIC_API_KEY to the server environment.");
  }
  const userId = await ensureUserRow();
  const doc = await getOwnedSourceDoc(brief.sourceDocId);
  if (!doc) throw new GenerationError("That source document wasn't found. Pick another one.");

  const db = getDb();
  const running = await db
    .select({ id: decks.id, generation: decks.generation })
    .from(decks)
    .where(and(eq(decks.userId, userId), eq(decks.status, "generating")));
  const active = running.filter((d) => {
    const g = GenerationStateSchema.safeParse(d.generation);
    return g.success && !isStale(g.data);
  });
  if (active.length > 0) {
    throw new GenerationError("You already have a deck being generated. Wait for it to finish, then start another.");
  }

  const now = new Date().toISOString();
  const queued: GenerationState = { stage: "queued", done: 0, total: brief.slideCount, startedAt: now, updatedAt: now };
  const [row] = await db
    .insert(decks)
    .values({
      userId,
      title: doc.filename.replace(/\.[a-z0-9]+$/i, "") || "New deck",
      styleFamily: brief.styleFamily,
      sourceDocId: doc.id,
      slides: [],
      status: "generating",
      generation: queued,
    })
    .returning({ id: decks.id });
  return { userId, deckId: row.id, sourceText: doc.text };
}

/** Writes pipeline progress to the deck row (always scoped to its owner). */
export function dbGenerationStore(userId: string, deckId: string): GenerationStore {
  const where = and(eq(decks.id, deckId), eq(decks.userId, userId));
  return {
    async progress(state) {
      await getDb().update(decks).set({ generation: state }).where(where);
    },
    async finish(deck, state) {
      await getDb()
        .update(decks)
        .set({ title: deck.title, styleFamily: deck.styleFamily, slides: SlidesSchema.parse(deck.slides), status: "ready", generation: state })
        .where(where);
    },
    async fail(state) {
      await getDb().update(decks).set({ status: "failed", generation: state }).where(where);
    },
  };
}

export interface DeckGenerationStatus {
  status: "ready" | "generating" | "failed";
  generation: GenerationState | null;
}

/**
 * Status for the progress screen. A generation that stopped reporting (server
 * restart, timeout) is shown as failed instead of spinning forever.
 */
export function effectiveStatus(status: string, generation: unknown, now = Date.now()): DeckGenerationStatus {
  const parsed = GenerationStateSchema.safeParse(generation);
  const g = parsed.success ? parsed.data : null;
  if (status === "generating" && g && isStale(g, now)) {
    return {
      status: "failed",
      generation: { ...g, stage: "failed", error: `Generation stopped responding (no progress for ${STALE_AFTER_MS / 60000} minutes). Please try again.` },
    };
  }
  const s = status === "generating" || status === "failed" ? status : "ready";
  return { status: s, generation: g };
}

export async function getOwnedDeckStatus(deckId: string): Promise<DeckGenerationStatus | null> {
  const userId = await requireUserId();
  const id = deckIdSchema.safeParse(deckId);
  if (!id.success) return null;
  const [row] = await getDb()
    .select({ status: decks.status, generation: decks.generation })
    .from(decks)
    .where(and(eq(decks.id, id.data), eq(decks.userId, userId)))
    .limit(1);
  return row ? effectiveStatus(row.status, row.generation) : null;
}
