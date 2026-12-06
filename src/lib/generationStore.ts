import "server-only";
import { track } from "@/lib/analytics";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { decks, sourceDocs } from "@/db/schema";
import {
  GenerationStateSchema,
  isStale,
  STALE_AFTER_MS,
  type GenerationState,
  type GenerationStore,
} from "@/ai/generateDeck";
import { recordDeckCredit } from "@/lib/plans";
import { insertVersion } from "@/lib/versionStore";
import { SlidesSchema } from "@/slides/schema";

/**
 * Generation persistence with no request session (no Clerk), so both the web
 * app and the background worker can use it. Every query is still scoped to
 * the owning user id that was stored when the deck was created.
 */

/** Writes pipeline progress to the deck row (always scoped to its owner). */
export function dbGenerationStore(userId: string, deckId: string): GenerationStore {
  const where = and(eq(decks.id, deckId), eq(decks.userId, userId));
  return {
    async progress(state) {
      await getDb().update(decks).set({ generation: state }).where(where);
    },
    async finish(deck, state) {
      const slides = SlidesSchema.parse(deck.slides);
      const [row] = await getDb()
        .update(decks)
        .set({ title: deck.title, styleFamily: deck.styleFamily, slides, status: "ready", generation: state })
        .where(where)
        .returning({ id: decks.id });
      // "As generated", so the user can always go back to it.
      if (row) {
        await insertVersion(userId, deckId, slides, "ai_generate");
        await track("deck_generated", userId, { slides: slides.length, family: deck.styleFamily });
      }
    },
    async fail(state) {
      const [row] = await getDb().update(decks).set({ status: "failed", generation: state }).where(where).returning({ id: decks.id });
      // A failed deck doesn't use up a monthly deck.
      if (row) await recordDeckCredit(userId, -1);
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

/**
 * Source text for a deck's generation, read by the worker. Joins on the deck's
 * own user id so a job can only ever read its owner's document.
 */
export async function loadGenerationSource(userId: string, deckId: string): Promise<string | null> {
  const [row] = await getDb()
    .select({ text: sourceDocs.text })
    .from(decks)
    .innerJoin(sourceDocs, and(eq(sourceDocs.id, decks.sourceDocId), eq(sourceDocs.userId, decks.userId)))
    .where(and(eq(decks.id, deckId), eq(decks.userId, userId)))
    .limit(1);
  return row?.text ?? null;
}
