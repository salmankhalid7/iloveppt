import "server-only";
import { BetaAccessError, signedInHasBetaAccess } from "@/lib/beta";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { decks } from "@/db/schema";
import { GenerationStateSchema, isStale, type GenerationState } from "@/ai/generateDeck";
import type { Brief } from "@/ai/outline";
import { deckIdSchema, ensureUserRow, requireUserId } from "@/lib/auth";
import { getOwnedSourceDoc } from "@/lib/sources";
import { effectiveStatus, type DeckGenerationStatus } from "@/lib/generationStore";

// Session-free parts live in generationStore.ts so the worker can use them.
import { allowanceFor, PLANS, recordDeckCredit } from "@/lib/plans";
export { dbGenerationStore, effectiveStatus, type DeckGenerationStatus } from "@/lib/generationStore";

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
  if (!(await signedInHasBetaAccess())) throw new GenerationError(new BetaAccessError().message);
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

  const allowance = await allowanceFor(userId);
  if (allowance.remaining <= 0) {
    const resets = new Date(allowance.resetsAt).toLocaleDateString("en", { month: "long", day: "numeric", timeZone: "UTC" });
    throw new GenerationError(
      `You've used all ${allowance.limit} AI decks on the ${PLANS[allowance.plan].name} plan this month. More on ${resets}, or upgrade on the pricing page.`,
    );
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
  // One deck credit; refunded if the generation fails (generationStore.fail).
  await recordDeckCredit(userId, 1);
  return { userId, deckId: row.id, sourceText: doc.text };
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
