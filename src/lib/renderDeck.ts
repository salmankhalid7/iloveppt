import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { decks } from "@/db/schema";
import { loadBrandForRender } from "@/lib/brandStore";
import { DeckSchema, type DeckContent } from "@/slides/schema";
import type { Brand } from "@/slides/tokens";

/** A deck plus its brand (logo inlined), ready to render without a session. */
export type RenderDeck = DeckContent & { brand?: Brand };

/**
 * Load a deck for rendering without a browser session (export worker, via a
 * signed render token). Always scoped to the owner id the token was signed
 * for, and validated like every read of stored slides.
 */
export async function loadDeckForRender(userId: string, deckId: string): Promise<RenderDeck | null> {
  const [row] = await getDb()
    .select({ title: decks.title, styleFamily: decks.styleFamily, slides: decks.slides, status: decks.status, brandKitId: decks.brandKitId })
    .from(decks)
    .where(and(eq(decks.id, deckId), eq(decks.userId, userId)))
    .limit(1);
  if (!row || row.status !== "ready") return null;
  const parsed = DeckSchema.safeParse(row);
  if (!parsed.success) return null;
  const brand = await loadBrandForRender(userId, row.brandKitId);
  return brand ? { ...parsed.data, brand } : parsed.data;
}
