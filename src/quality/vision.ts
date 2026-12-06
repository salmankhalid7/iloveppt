import { z } from "zod";
import { generateStructured, type AiDeps } from "@/ai/client";
import { VISION_PROMPT_VERSION, VISION_SYSTEM, visionUserPrompt } from "@/ai/prompts/vision";
import { editablePaths, getField, pathKey } from "@/editor/fields";
import type { Slide } from "@/slides/schema";
import type { Issue } from "./checks";

/**
 * Quality check, the vision half: the strong model looks at rendered slides
 * (PNG) and reports focal point, alignment/crowding and title fit. Slides
 * go in batches so each call stays small.
 */

export const VISION_BATCH = 6;

export function visionSchemaFor(slides: Slide[], numbers: number[]) {
  const keys = new Set(slides.flatMap((s) => editablePaths(s).map((p) => pathKey(p))));
  return z.object({
    slides: z
      .array(
        z.object({
          number: z.number().int().refine((n) => numbers.includes(n), "Use the slide numbers you were shown"),
          issues: z
            .array(
              z.object({
                problem: z.enum(["no_focal_point", "crowded", "misaligned", "off_topic"]),
                field: z
                  .string()
                  .optional()
                  .refine((k) => k === undefined || keys.has(k), "field must be one of the listed keys"),
                detail: z.string().trim().min(3).max(220),
              }),
            )
            .max(3),
        }),
      )
      .describe("Only slides with problems"),
  });
}

export async function visionReview(
  input: { userId: string; slides: Slide[]; images: Buffer[]; firstNumber?: number },
  deps?: AiDeps,
): Promise<{ issues: Issue[]; costUsd: number; promptVersion: string }> {
  const issues: Issue[] = [];
  let costUsd = 0;
  for (let start = 0; start < input.slides.length; start += VISION_BATCH) {
    const batch = input.slides.slice(start, start + VISION_BATCH);
    const numbers = batch.map((_, i) => (input.firstNumber ?? 1) + start + i);
    const result = await generateStructured(
      {
        userId: input.userId,
        action: "vision_check",
        tier: "strong",
        schema: visionSchemaFor(batch, numbers),
        system: VISION_SYSTEM,
        prompt: visionUserPrompt(
          batch.map((s, i) => ({ number: numbers[i], fields: editablePaths(s).map((p) => ({ key: pathKey(p), text: String(getField(s, p)) })) })),
        ),
        images: input.images.slice(start, start + VISION_BATCH).map((b) => ({ mediaType: "image/png" as const, base64: b.toString("base64") })),
        maxTokens: 3000,
      },
      deps,
    );
    costUsd += result.costUsd;
    for (const s of result.data.slides) {
      const slide = batch[numbers.indexOf(s.number)];
      for (const i of s.issues) issues.push({ slideId: slide.id, kind: i.problem, path: i.field, severity: "warning", message: i.detail });
    }
  }
  return { issues, costUsd, promptVersion: VISION_PROMPT_VERSION };
}
