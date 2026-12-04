import "server-only";
import { generateStructured, type AiDeps, type StructuredResult } from "./client";
import { outlineSchemaFor, type Brief, type Outline } from "./outline";
import { OUTLINE_PROMPT_VERSION, OUTLINE_SYSTEM, outlineUserPrompt } from "./prompts/outline";
import { splitSentences, type Sentence } from "./sentences";

export interface PlannedOutline extends StructuredResult<Outline> {
  /** The numbered sentences the outline's sourceRefs point into. */
  sentences: Sentence[];
  promptVersion: string;
}

/**
 * Stage 2: brief + source text → outline with cited sentence ids.
 * Uses the strong model; invalid plans (bad refs, ungrounded numbers, repeated
 * layouts…) get one corrective retry inside generateStructured.
 */
export async function planOutline(
  userId: string,
  brief: Pick<Brief, "audience" | "goal" | "slideCount" | "styleFamily">,
  sourceText: string,
  deps?: AiDeps,
): Promise<PlannedOutline> {
  const sentences = splitSentences(sourceText);
  if (sentences.length === 0) throw new Error("Source document has no sentences");

  const result = await generateStructured(
    {
      userId,
      action: "outline",
      tier: "strong",
      schema: outlineSchemaFor(sentences, brief.slideCount),
      system: OUTLINE_SYSTEM,
      prompt: outlineUserPrompt(brief, sentences),
    },
    deps,
  );
  return { ...result, sentences, promptVersion: OUTLINE_PROMPT_VERSION };
}
