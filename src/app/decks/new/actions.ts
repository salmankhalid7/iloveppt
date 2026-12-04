"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { generateDeck } from "@/ai/generateDeck";
import { BriefSchema } from "@/ai/outline";
import { enqueueGenerateDeck, workerEnabled } from "@/jobs/queue";
import { dbGenerationStore, GenerationError, startGeneration } from "@/lib/generation";

export interface CreateDeckState {
  error?: string;
}

/**
 * Validate the brief, create a "generating" deck, start the AI pipeline and
 * send the user to the deck's progress screen.
 *
 * With WORKER_ENABLED=1 the pipeline runs as a pg-boss job on the worker
 * (retried if the worker dies). Without it (local dev) it runs after the
 * response with `after`, bounded by this page's maxDuration.
 */
export async function createDeck(_prev: CreateDeckState, formData: FormData): Promise<CreateDeckState> {
  const parsed = BriefSchema.safeParse({
    sourceDocId: formData.get("sourceDocId"),
    audience: formData.get("audience"),
    goal: formData.get("goal"),
    slideCount: Number(formData.get("slideCount")),
    styleFamily: formData.get("styleFamily"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Please check the form." };
  }

  let started;
  try {
    started = await startGeneration(parsed.data);
  } catch (err) {
    if (err instanceof GenerationError) return { error: err.message };
    throw err;
  }

  const { userId, deckId, sourceText } = started;
  const store = dbGenerationStore(userId, deckId);

  if (workerEnabled()) {
    try {
      await enqueueGenerateDeck({ userId, deckId, brief: parsed.data });
    } catch (err) {
      console.error("enqueue generate-deck failed", err);
      const now = new Date().toISOString();
      await store.fail({
        stage: "failed",
        done: 0,
        total: parsed.data.slideCount,
        startedAt: now,
        updatedAt: now,
        error: "We couldn't start generating right now. Please try again in a minute.",
      });
    }
  } else {
    after(() => generateDeck(userId, parsed.data, sourceText, store));
  }
  redirect(`/decks/${deckId}`);
}
