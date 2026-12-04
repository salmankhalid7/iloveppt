import type { Overflow } from "@/slides/fit";
import { pathKey } from "@/slides/fit";

/** Stage 5: shorten text that doesn't fit its layout. Bump when the text changes. */
export const FIT_PROMPT_VERSION = "fit-v1";

export const FIT_SYSTEM = `You shorten text on presentation slides so it fits the space its layout gives it. Font sizes are fixed, so the only way to fit is fewer characters.

Rules:
- Keep the meaning, the key word first, and every number exactly as written. Never add a number, name or claim.
- Cut filler and repetition first, then use shorter words. Don't use abbreviations a reader wouldn't know.
- Each field has a character limit; stay under it.
- Keep the same language, tone and grammatical form (a fragment stays a fragment, a sentence stays a sentence).
- Return every field you are given, each with its path unchanged.`;

export function fitUserPrompt(slideTitle: string, overflows: Overflow[]): string {
  const fields = overflows
    .map((o) => `- path: ${pathKey(o.path)}\n  limit: ${o.maxChars} characters\n  text: ${o.text}`)
    .join("\n");
  return `Slide: ${slideTitle}

These fields are too long for their space:
${fields}`;
}
