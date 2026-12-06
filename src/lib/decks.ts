import "server-only";
import { track } from "@/lib/analytics";
import { requireBetaAccess } from "@/lib/beta";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { decks } from "@/db/schema";
import { deckIdSchema, ensureUserRow, requireUserId } from "@/lib/auth";
import { deleteStoredFiles, exportKeysFor } from "@/lib/exportFiles";
import { SAMPLE_DECKS } from "@/slides/samples";
import { DeckSchema } from "@/slides/schema";

export const sampleSlugSchema = z.enum(SAMPLE_DECKS.map((d) => d.slug) as [string, ...string[]]);

/** Copy a sample deck into the signed-in user's decks. Returns the new deck id. */
export async function createDeckFromSample(slug: string): Promise<string> {
  const parsedSlug = sampleSlugSchema.parse(slug);
  const sample = SAMPLE_DECKS.find((d) => d.slug === parsedSlug)!;
  const content = DeckSchema.parse(sample.deck); // validate on write, like every deck
  const userId = await ensureUserRow();
  await requireBetaAccess();

  const [row] = await getDb()
    .insert(decks)
    .values({ userId, title: content.title, styleFamily: content.styleFamily, slides: content.slides })
    .returning({ id: decks.id });
  await track("deck_from_sample", userId, { sample: parsedSlug });
  return row.id;
}

/**
 * Delete a deck if the signed-in user owns it, with its exported files.
 * Returns false if there was nothing to delete.
 */
export async function deleteOwnedDeck(deckId: string): Promise<boolean> {
  const userId = await requireUserId();
  const parsed = deckIdSchema.safeParse(deckId);
  if (!parsed.success) return false;

  // Export rows cascade with the deck; their files must be removed separately.
  const files = await exportKeysFor(userId, parsed.data);
  const deleted = await getDb()
    .delete(decks)
    .where(and(eq(decks.id, parsed.data), eq(decks.userId, userId)))
    .returning({ id: decks.id });
  if (deleted.length > 0) await deleteStoredFiles(files);
  return deleted.length > 0;
}
