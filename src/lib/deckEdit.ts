import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { decks } from "@/db/schema";
import { GenerationStateSchema } from "@/ai/generateDeck";
import { remapReport } from "@/editor/ops";
import { splitSentences } from "@/ai/sentences";
import { getOwnedDeck } from "@/lib/auth";
import { reviewSlides, type DeckReview } from "@/lib/deckReview";
import { loadBrandForRender } from "@/lib/brandStore";
import { getOwnedSourceDoc } from "@/lib/sources";
import { checkpointIfDue, insertVersion } from "@/lib/versionStore";
import { SlidesSchema, type Slide } from "@/slides/schema";

export type SaveResult =
  | { ok: true; updatedAt: string; review: DeckReview }
  | { ok: false; reason: "not_found" | "not_ready" | "invalid" | "conflict"; message: string };

/**
 * Replace a deck's slides from the editor. Ownership checked, slides
 * validated, and an optimistic version check: the save only applies if the
 * deck hasn't changed since the editor loaded it (another tab, a regenerate),
 * so nothing is silently overwritten.
 */
export async function saveOwnedSlides(
  deckId: string,
  input: unknown,
  expectedUpdatedAt: string,
  /** Keep the deck as it was before this save as a version ("before AI edit", "before restore"). */
  opts: { snapshot?: "ai_edit" | "restore" } = {},
): Promise<SaveResult> {
  const deck = await getOwnedDeck(deckId);
  if (!deck) return { ok: false, reason: "not_found", message: "Deck not found." };
  if (deck.status !== "ready") return { ok: false, reason: "not_ready", message: "This deck is still being generated." };

  const parsed = SlidesSchema.safeParse(input);
  if (!parsed.success || parsed.data.length === 0) {
    return { ok: false, reason: "invalid", message: parsed.success ? "A deck needs at least one slide." : parsed.error.issues[0].message };
  }
  const expected = new Date(expectedUpdatedAt);
  if (Number.isNaN(expected.getTime())) return { ok: false, reason: "invalid", message: "Missing version." };

  const slides = parsed.data;
  const source = deck.sourceDocId ? await getOwnedSourceDoc(deck.sourceDocId) : null;
  // Fit depends on the brand's heading font, so measure with the deck's look.
  const brand = await loadBrandForRender(deck.userId, deck.brandKitId, "none");
  const look = brand ? { family: deck.styleFamily, brand } : deck.styleFamily;
  const review = reviewSlides(slides, look, source ? splitSentences(source.text) : null);

  // Keep the generation report's "needs a look" markers on the same slides,
  // with the fit check redone for the new text, and "couldn't write this
  // slide" cleared once the user has edited it.
  const gen = GenerationStateSchema.safeParse(deck.generation);
  let generation = deck.generation;
  if (gen.success && gen.data.report) {
    const report = remapReport(gen.data.report, deck.slides, slides);
    const edited = editedSlideIds(deck.slides, slides);
    generation = {
      ...gen.data,
      report: {
        ...report,
        fallbacks: report.fallbacks.filter((i) => !edited.has(slides[i].id)),
        overflowing: slides.flatMap((s, index) => (review.overflow[s.id] ? [{ index, paths: review.overflow[s.id].map((o) => o.path) }] : [])),
      },
    };
  }

  const now = new Date();
  const [row] = await getDb()
    .update(decks)
    .set({ slides, generation, updatedAt: now })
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
  // History: the state before this save, always before an AI edit or a
  // restore, otherwise as a checkpoint every few minutes.
  if (opts.snapshot) await insertVersion(deck.userId, deck.id, deck.slides, opts.snapshot);
  else await checkpointIfDue(deck.userId, deck.id, deck.slides, now);

  return { ok: true, updatedAt: row.updatedAt.toISOString(), review };
}

/** Slides (by id) whose content differs from the stored version of the same slide. */
function editedSlideIds(before: Slide[], after: Slide[]): Set<string> {
  const old = new Map(before.map((s) => [s.id, JSON.stringify(s)]));
  return new Set(after.filter((s) => old.has(s.id) && old.get(s.id) !== JSON.stringify(s)).map((s) => s.id));
}
