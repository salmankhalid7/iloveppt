import { generateDeck, type GenerationStore } from "@/ai/generateDeck";
import type { AiDeps } from "@/ai/client";
import { GenerateDeckJobSchema } from "./queue";

export interface GenerateDeckJobDeps {
  loadSource(userId: string, deckId: string): Promise<string | null>;
  store(userId: string, deckId: string): GenerationStore;
  ai?: AiDeps;
}

/**
 * Worker handler for one generate-deck job. Pipeline failures (refusal, bad
 * output, API errors) are recorded on the deck by generateDeck and don't
 * throw, so they aren't retried and don't spend money twice. Only a crash
 * (database down, process killed) leaves the job for pg-boss to retry.
 */
export async function runGenerateDeckJob(data: unknown, deps: GenerateDeckJobDeps): Promise<void> {
  const job = GenerateDeckJobSchema.parse(data);
  const store = deps.store(job.userId, job.deckId);
  const text = await deps.loadSource(job.userId, job.deckId);

  if (text === null) {
    const now = new Date().toISOString();
    await store.fail({
      stage: "failed",
      done: 0,
      total: job.brief.slideCount,
      startedAt: now,
      updatedAt: now,
      error: "The source document for this deck was deleted. Pick another document and try again.",
    });
    return;
  }

  await generateDeck(job.userId, job.brief, text, store, deps.ai);
}
