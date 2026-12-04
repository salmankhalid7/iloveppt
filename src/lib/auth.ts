import "server-only";
import { auth, currentUser } from "@clerk/nextjs/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { decks, users, type Deck } from "@/db/schema";
import { effectiveStatus } from "@/lib/generation";
import { SlideSchema, SlidesSchema, StyleFamilySchema, type Slide, type StyleFamily } from "@/slides/schema";

export type OwnedDeck = Omit<Deck, "slides" | "styleFamily"> & { slides: Slide[]; styleFamily: StyleFamily };

/** A stored style family that no longer exists falls back to the default. */
const storedFamily = StyleFamilySchema.catch("consulting");

/**
 * Returns the signed-in user's Clerk ID. Redirects to sign-in when called from
 * a page and returns 404/401 from a route handler when nobody is signed in.
 */
export async function requireUserId(): Promise<string> {
  const { userId } = await auth.protect();
  return userId;
}

/**
 * Makes sure the signed-in user has a row in `users`. The Clerk webhook normally
 * does this; call it before the first insert so a slow or missed webhook can't
 * break foreign keys.
 */
export async function ensureUserRow(): Promise<string> {
  const userId = await requireUserId();
  const user = await currentUser();
  const email = user?.primaryEmailAddress?.emailAddress ?? null;
  await getDb()
    .insert(users)
    .values({ id: userId, email })
    .onConflictDoNothing({ target: users.id });
  return userId;
}

export const deckIdSchema = z.uuid();

/** The deck if it exists and belongs to the signed-in user, otherwise null. */
export async function getOwnedDeck(deckId: string): Promise<OwnedDeck | null> {
  const userId = await requireUserId();
  const parsed = deckIdSchema.safeParse(deckId);
  if (!parsed.success) return null;

  const [deck] = await getDb()
    .select()
    .from(decks)
    .where(and(eq(decks.id, parsed.data), eq(decks.userId, userId)))
    .limit(1);
  if (!deck) return null;
  // Never trust stored slides: throws if the jsonb doesn't match the schema.
  return { ...deck, styleFamily: storedFamily.parse(deck.styleFamily), slides: SlidesSchema.parse(deck.slides) };
}

export interface DeckSummary {
  id: string;
  title: string;
  styleFamily: StyleFamily;
  slideCount: number;
  status: "ready" | "generating" | "failed";
  /** First slide for the thumbnail; null when the deck is empty or the slide is invalid. */
  firstSlide: Slide | null;
  updatedAt: Date;
}

/** All decks owned by the signed-in user, newest first, without loading every slide. */
export async function listOwnedDecks(): Promise<DeckSummary[]> {
  const userId = await requireUserId();
  const rows = await getDb()
    .select({
      id: decks.id,
      title: decks.title,
      styleFamily: decks.styleFamily,
      updatedAt: decks.updatedAt,
      status: decks.status,
      generation: decks.generation,
      slideCount: sql<number>`jsonb_array_length(${decks.slides})`.mapWith(Number),
      firstSlide: sql<unknown>`${decks.slides} -> 0`,
    })
    .from(decks)
    .where(eq(decks.userId, userId))
    .orderBy(desc(decks.updatedAt));

  return rows.map(({ generation, ...row }) => {
    const first = SlideSchema.safeParse(row.firstSlide);
    return {
      ...row,
      status: effectiveStatus(row.status, generation).status,
      styleFamily: storedFamily.parse(row.styleFamily),
      firstSlide: first.success ? first.data : null,
    };
  });
}
