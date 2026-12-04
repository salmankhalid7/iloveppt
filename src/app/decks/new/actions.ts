"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { generateDeck } from "@/ai/generateDeck";
import { BriefSchema } from "@/ai/outline";
import { dbGenerationStore, GenerationError, startGeneration } from "@/lib/generation";

export interface CreateDeckState {
  error?: string;
}

/**
 * Validate the brief, create a "generating" deck, run the AI pipeline after
 * the response, and send the user to the deck's progress screen.
 *
 * TODO(Phase 3): move the pipeline onto the pg-boss worker. `after` is
 * best-effort and bounded by this page's maxDuration (300 s).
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
  after(() => generateDeck(userId, parsed.data, sourceText, dbGenerationStore(userId, deckId)));
  redirect(`/decks/${deckId}`);
}
