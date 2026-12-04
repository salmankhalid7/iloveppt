import "server-only";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { decks } from "@/db/schema";
import { deckIdSchema, ensureUserRow, requireUserId } from "@/lib/auth";
import { SAMPLE_DECKS } from "@/slides/samples";
import { DeckSchema } from "@/slides/schema";

export const sampleSlugSchema = z.enum(SAMPLE_DECKS.map((d) => d.slug) as [string, ...string[]]);

/** Copy a sample deck into the signed-in user's decks. Returns the new deck id. */
export async function createDeckFromSample(slug: string): Promise<string> {
  const parsedSlug = sampleSlugSchema.parse(slug);
  const sample = SAMPLE_DECKS.find((d) => d.slug === parsedSlug)!;
  const content = DeckSchema.parse(sample.deck); // validate on write, like every deck
  const userId = await ensureUserRow();

  const [row] = await getDb()
    .insert(decks)
    .values({ userId, title: content.title, styleFamily: content.styleFamily, slides: content.slides })
    .returning({ id: decks.id });
  return row.id;
}

/** Delete a deck if the signed-in user owns it. Returns false if there was nothing to delete. */
export async function deleteOwnedDeck(deckId: string): Promise<boolean> {
  const userId = await requireUserId();
  const parsed = deckIdSchema.safeParse(deckId);
  if (!parsed.success) return false;

  const deleted = await getDb()
    .delete(decks)
    .where(and(eq(decks.id, parsed.data), eq(decks.userId, userId)))
    .returning({ id: decks.id });
  return deleted.length > 0;
}
