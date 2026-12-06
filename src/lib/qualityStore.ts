import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { decks, sourceDocs } from "@/db/schema";
import { splitSentences } from "@/ai/sentences";
import { screenshotDeck } from "@/export/pdf";
import { loadBrandForRender } from "@/lib/brandStore";
import { insertVersion } from "@/lib/versionStore";
import { qualityLoop } from "@/quality/loop";
import { SlidesSchema, StyleFamilySchema } from "@/slides/schema";

/**
 * The vision half of the quality loop for a freshly generated deck, run by
 * the worker once the deck is saved (the renderer needs a saved deck).
 * Session-free: scoped by the stored owner id. Fixes are saved with a
 * "before AI edit" version so the user can go back to the deck as generated.
 */
export async function reviewGeneratedDeck(userId: string, deckId: string, baseUrl: string): Promise<{ fixed: number; issues: number } | null> {
  const db = getDb();
  const where = and(eq(decks.id, deckId), eq(decks.userId, userId));
  const [row] = await db
    .select({ slides: decks.slides, styleFamily: decks.styleFamily, status: decks.status, brandKitId: decks.brandKitId, sourceDocId: decks.sourceDocId, updatedAt: decks.updatedAt })
    .from(decks)
    .where(where)
    .limit(1);
  if (!row || row.status !== "ready") return null;
  const slides = SlidesSchema.parse(row.slides);
  const family = StyleFamilySchema.parse(row.styleFamily);
  const [source] = row.sourceDocId
    ? await db.select({ text: sourceDocs.text }).from(sourceDocs).where(and(eq(sourceDocs.id, row.sourceDocId), eq(sourceDocs.userId, userId))).limit(1)
    : [];
  const brand = await loadBrandForRender(userId, row.brandKitId, "none");

  let rendered = false;
  const result = await qualityLoop({
    userId,
    slides,
    look: brand ? { family, brand } : family,
    sentences: source ? splitSentences(source.text) : null,
    render: async () => {
      if (rendered) return null;
      rendered = true;
      return screenshotDeck({ deckId, userId }, baseUrl);
    },
  });
  if (result.fixed > 0) {
    // Only if nobody edited it meanwhile (same version as we read).
    const [saved] = await db
      .update(decks)
      .set({ slides: SlidesSchema.parse(result.slides) })
      .where(and(where, sql`date_trunc('milliseconds', ${decks.updatedAt}) = ${row.updatedAt.toISOString()}::timestamptz`))
      .returning({ id: decks.id });
    if (saved) await insertVersion(userId, deckId, slides, "ai_edit");
  }
  return { fixed: result.fixed, issues: result.issues.length };
}
