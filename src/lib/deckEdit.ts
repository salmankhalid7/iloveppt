import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { decks } from "@/db/schema";
import { GenerationStateSchema } from "@/ai/generateDeck";
import { remapReport } from "@/editor/ops";
import { getOwnedDeck } from "@/lib/auth";
import { SlidesSchema } from "@/slides/schema";

export type SaveResult =
  | { ok: true; updatedAt: string }
  | { ok: false; reason: "not_found" | "not_ready" | "invalid" | "conflict"; message: string };

/**
 * Replace a deck's slides from the editor. Ownership checked, slides
 * validated, and an optimistic version check: the save only applies if the
 * deck hasn't changed since the editor loaded it (another tab, a regenerate),
 * so nothing is silently overwritten.
 */
export async function saveOwnedSlides(deckId: string, input: unknown, expectedUpdatedAt: string): Promise<SaveResult> {
  const deck = await getOwnedDeck(deckId);
  if (!deck) return { ok: false, reason: "not_found", message: "Deck not found." };
  if (deck.status !== "ready") return { ok: false, reason: "not_ready", message: "This deck is still being generated." };

  const parsed = SlidesSchema.safeParse(input);
  if (!parsed.success || parsed.data.length === 0) {
    return { ok: false, reason: "invalid", message: parsed.success ? "A deck needs at least one slide." : parsed.error.issues[0].message };
  }
  const expected = new Date(expectedUpdatedAt);
  if (Number.isNaN(expected.getTime())) return { ok: false, reason: "invalid", message: "Missing version." };

  // Keep the generation report's "needs a look" markers on the same slides.
  const gen = GenerationStateSchema.safeParse(deck.generation);
  const generation =
    gen.success && gen.data.report ? { ...gen.data, report: remapReport(gen.data.report, deck.slides, parsed.data) } : deck.generation;

  const now = new Date();
  const [row] = await getDb()
    .update(decks)
    .set({ slides: parsed.data, generation, updatedAt: now })
    .where(
      and(
        eq(decks.id, deck.id),
        eq(decks.userId, deck.userId),
        // Version check in the same statement (no race). Postgres keeps
        // microseconds, JS dates milliseconds: compare at millisecond precision.
        sql`date_trunc('milliseconds', ${decks.updatedAt}) = ${expected.toISOString()}::timestamptz`,
      ),
    )
    .returning({ updatedAt: decks.updatedAt });

  if (!row) {
    return { ok: false, reason: "conflict", message: "This deck was changed somewhere else (another tab?). Reload to get the latest version." };
  }
  return { ok: true, updatedAt: row.updatedAt.toISOString() };
}
