import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { DeckSchema, type DeckContent } from "@/slides/schema";
import { AiOutputError, AiRefusalError, type AiDeps } from "./client";
import { writeSlides } from "./content";
import { fitDeck } from "./fit";
import type { Brief } from "./outline";
import { planOutline } from "./planOutline";
import { splitSentences } from "./sentences";
import { qualityLoop } from "@/quality/loop";

/**
 * The deck pipeline (PLAN.md §7): plan → write → arrange layouts → fit →
 * quality check (code checks with up to two fix rounds; the vision check runs
 * on the saved deck, see src/jobs/generateDeckJob.ts).
 * Progress and the final report are stored on the deck (decks.generation) so
 * the progress screen can poll it.
 */

export const GENERATION_STAGES = ["queued", "planning", "writing", "fitting", "checking", "done", "failed"] as const;
export type GenerationStage = (typeof GENERATION_STAGES)[number];

/** A generation that hasn't reported progress for this long is considered dead. */
export const STALE_AFTER_MS = 10 * 60 * 1000;

export const GenerationStateSchema = z.object({
  stage: z.enum(GENERATION_STAGES),
  /** Progress within the stage (slides written so far). */
  done: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
  startedAt: z.string(),
  updatedAt: z.string(),
  /** Safe to show the user. */
  error: z.string().optional(),
  report: z
    .object({
      /** Slides the writer couldn't fill, now plain statements. */
      fallbacks: z.array(z.number().int()),
      /** Slides whose text still doesn't fit. */
      overflowing: z.array(z.object({ index: z.number().int(), paths: z.array(z.string()) })),
      repeats: z.array(z.number().int()),
      costUsd: z.number(),
      seconds: z.number(),
      promptVersions: z.record(z.string(), z.string()),
    })
    .optional(),
});
export type GenerationState = z.infer<typeof GenerationStateSchema>;

/** Where progress goes; the app's implementation writes to the decks table. */
export interface GenerationStore {
  progress(state: GenerationState): Promise<void>;
  finish(deck: DeckContent, state: GenerationState): Promise<void>;
  fail(state: GenerationState): Promise<void>;
}

/** Turn a pipeline error into a message the user can act on. */
export function userMessage(err: unknown): string {
  if (err instanceof AiRefusalError) return "The AI declined to make a deck from this document. Try a different document or brief.";
  if (err instanceof AiOutputError) return "We couldn't build a valid deck outline from this document. Try again, or adjust the goal or slide count.";
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
    return "AI generation isn't set up correctly on the server (API key). Please contact support.";
  }
  if (err instanceof Anthropic.RateLimitError || err instanceof Anthropic.InternalServerError) {
    return "The AI service is busy. Please try again in a minute.";
  }
  return "Something went wrong while generating this deck. Please try again.";
}

export function isStale(state: Pick<GenerationState, "stage" | "updatedAt">, now = Date.now()): boolean {
  return state.stage !== "done" && state.stage !== "failed" && now - Date.parse(state.updatedAt) > STALE_AFTER_MS;
}

export async function generateDeck(
  userId: string,
  brief: Pick<Brief, "audience" | "goal" | "slideCount" | "styleFamily">,
  sourceText: string,
  store: GenerationStore,
  deps?: AiDeps,
  now: () => Date = () => new Date(),
): Promise<void> {
  const startedAt = now();
  let state: GenerationState = {
    stage: "planning",
    done: 0,
    total: brief.slideCount,
    startedAt: startedAt.toISOString(),
    updatedAt: startedAt.toISOString(),
  };
  const update = async (patch: Partial<GenerationState>) => {
    state = { ...state, ...patch, updatedAt: now().toISOString() };
    await store.progress(state);
  };

  try {
    await update({ stage: "planning" });
    const plan = await planOutline(userId, brief, sourceText, deps);

    await update({ stage: "writing", done: 0, total: plan.data.slides.length });
    const written = await writeSlides(userId, brief, plan.data, plan.sentences, deps, (done, total) =>
      update({ done, total }),
    );

    await update({ stage: "fitting", done: 0, total: written.deck.slides.length });
    const fitted = await fitDeck(userId, written.deck, deps);

    await update({ stage: "checking", done: 0, total: fitted.deck.slides.length });
    const quality = await qualityLoop(
      { userId, slides: fitted.deck.slides, look: fitted.deck.styleFamily, sentences: splitSentences(sourceText) },
      deps,
    );

    const deck = DeckSchema.parse({ ...fitted.deck, slides: quality.slides });
    const finished = now();
    state = {
      ...state,
      stage: "done",
      done: deck.slides.length,
      total: deck.slides.length,
      updatedAt: finished.toISOString(),
      report: {
        fallbacks: written.fallbacks,
        overflowing: quality.issues
          .filter((i) => i.kind === "overflow")
          .reduce<{ index: number; paths: string[] }[]>((out, i) => {
            const index = deck.slides.findIndex((s) => s.id === i.slideId);
            const row = out.find((o) => o.index === index);
            if (row) row.paths.push(i.path ?? "");
            else out.push({ index, paths: [i.path ?? ""] });
            return out;
          }, []),
        repeats: fitted.repeats,
        // Successful calls only; failed attempts are still in usage_events.
        costUsd: Number((plan.costUsd + written.costUsd + quality.costUsd).toFixed(6)),
        seconds: Math.round((finished.getTime() - startedAt.getTime()) / 1000),
        promptVersions: { outline: plan.promptVersion, content: written.promptVersion, fit: fitted.promptVersion, quality: "quality-v1" },
      },
    };
    await store.finish(deck, state);
  } catch (err) {
    console.error("deck generation failed", err);
    state = { ...state, stage: "failed", error: userMessage(err), updatedAt: now().toISOString() };
    await store.fail(state);
  }
}
