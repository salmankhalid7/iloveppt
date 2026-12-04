import "server-only";
import { auth, currentUser } from "@clerk/nextjs/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { decks, users, type Deck } from "@/db/schema";
import { SlidesSchema, type Slide } from "@/slides/schema";

export type OwnedDeck = Omit<Deck, "slides"> & { slides: Slide[] };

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

const deckIdSchema = z.uuid();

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
  return { ...deck, slides: SlidesSchema.parse(deck.slides) };
}

/** All decks owned by the signed-in user, newest first. */
export async function listOwnedDecks(): Promise<Deck[]> {
  const userId = await requireUserId();
  return getDb()
    .select()
    .from(decks)
    .where(eq(decks.userId, userId))
    .orderBy(desc(decks.updatedAt));
}
