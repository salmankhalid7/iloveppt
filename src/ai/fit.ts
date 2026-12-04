import "server-only";
import { z } from "zod";
import { findOverflows, pathKey, type Overflow } from "@/slides/fit";
import { arrangeDeck, fittingVariants, resolveVariant } from "@/slides/layoutSelect";
import { SlideSchema, type DeckContent, type Slide, type StyleFamily } from "@/slides/schema";
import { AiOutputError, AiRefusalError, generateStructured, type AiDeps } from "./client";
import { mapLimit, WRITE_CONCURRENCY } from "./content";
import { findNumbers } from "./grounding";
import { FIT_PROMPT_VERSION, FIT_SYSTEM, fitUserPrompt } from "./prompts/fit";

/**
 * Stage 5: fit (PLAN.md §6.5). For each slide whose text overflows its layout:
 * 1. ask the cheap model to shorten just those fields (up to 2 rounds),
 * 2. if still too long, switch to a roomier layout variant,
 * 3. otherwise report it. Text is never shrunk below the type scale.
 */

export const SHORTEN_ROUNDS = 2;

export type FitStatus = "fits" | "shortened" | "roomier" | "overflow";

export interface FittedSlide {
  slide: Slide;
  status: FitStatus;
  /** Fields still too long when status is "overflow". */
  overflows: Overflow[];
}

/** Numbers (by value) a shortened text may contain: only those already there. */
function numbersOf(text: string): Set<number> {
  return new Set(findNumbers(text).map((n) => n.value));
}

/**
 * What the model must return: one shortened text per overflowing field, under
 * its character limit, with no numbers the original didn't have.
 */
export function shortenSchemaFor(overflows: Overflow[]) {
  const byKey = new Map(overflows.map((o) => [pathKey(o.path), o]));
  const keys = [...byKey.keys()] as [string, ...string[]];
  return z
    .object({
      fields: z.array(z.object({ path: z.enum(keys), text: z.string().trim().min(1) })),
    })
    .superRefine((value, ctx) => {
      const seen = new Set<string>();
      value.fields.forEach((f, i) => {
        const o = byKey.get(f.path)!;
        seen.add(f.path);
        if ([...f.text].length > o.maxChars) {
          ctx.addIssue({ code: "custom", path: ["fields", i, "text"], message: `${f.path} is ${[...f.text].length} characters; limit ${o.maxChars}` });
        }
        const allowed = numbersOf(o.text);
        const added = findNumbers(f.text).filter((n) => !allowed.has(n.value)).map((n) => n.raw);
        if (added.length) {
          ctx.addIssue({ code: "custom", path: ["fields", i, "text"], message: `${f.path} adds numbers not in the original: ${added.join(", ")}` });
        }
      });
      for (const key of keys) {
        if (!seen.has(key)) ctx.addIssue({ code: "custom", path: ["fields"], message: `Missing field ${key}` });
      }
    });
}

/** Write `value` at `path` in a copy of the slide. */
export function setAtPath(slide: Slide, path: (string | number)[], value: string): Slide {
  const copy = structuredClone(slide) as Record<string | number, unknown>;
  let node = copy as Record<string | number, unknown>;
  for (const key of path.slice(0, -1)) node = node[key] as Record<string | number, unknown>;
  const last = path.at(-1)!;
  // Measured text is display text: the source line has a "Source: " prefix and
  // headings use non-breaking hyphens (keepHyphens). Store plain text.
  const plain = value.replace(/‑/g, "-");
  node[last] = path.length === 1 && last === "source" ? plain.replace(/^Source:\s*/, "") : plain;
  return copy as unknown as Slide;
}

export async function fitSlide(userId: string, slide: Slide, family: StyleFamily, deps?: AiDeps): Promise<FittedSlide> {
  let current = slide;
  let shortened = false;

  for (let round = 0; round < SHORTEN_ROUNDS; round++) {
    const all = findOverflows(current, family);
    if (all.length === 0) return { slide: current, status: shortened ? "shortened" : "fits", overflows: [] };
    const overflows = all.filter((o) => o.editable);
    if (overflows.length === 0) break; // only combined fields overflow: nothing to rewrite
    try {
      const result = await generateStructured(
        {
          userId,
          action: "fit",
          tier: "cheap",
          schema: shortenSchemaFor(overflows),
          system: FIT_SYSTEM,
          prompt: fitUserPrompt("title" in current ? (current.title ?? "") : "", overflows),
        },
        deps,
      );
      const byKey = new Map(overflows.map((o) => [pathKey(o.path), o.path]));
      let next = current;
      for (const f of result.data.fields) next = setAtPath(next, byKey.get(f.path)!, f.text);
      const parsed = SlideSchema.safeParse(next);
      if (!parsed.success) break; // shortened text broke a slide rule; stop editing text
      current = parsed.data;
      shortened = true;
    } catch (err) {
      if (err instanceof AiOutputError || err instanceof AiRefusalError) break;
      throw err;
    }
  }

  if (findOverflows(current, family).length === 0) return { slide: current, status: "shortened", overflows: [] };

  // Roomier layout: any other variant the content fits, roomiest last.
  const now = resolveVariant(current);
  for (const variant of fittingVariants(current).filter((v) => v !== now).reverse()) {
    const candidate = { ...current, variant } as Slide;
    if (findOverflows(candidate, family).length === 0) return { slide: candidate, status: "roomier", overflows: [] };
  }

  return { slide: current, status: "overflow", overflows: findOverflows(current, family) };
}

export interface FittedDeck {
  deck: DeckContent;
  statuses: FitStatus[];
  /** Slides still overflowing, for the quality check and the editor to flag. */
  overflowing: { index: number; paths: string[] }[];
  repeats: number[];
  promptVersion: string;
}

export async function fitDeck(userId: string, deck: DeckContent, deps?: AiDeps): Promise<FittedDeck> {
  const fitted = await mapLimit(deck.slides, WRITE_CONCURRENCY, (slide) => fitSlide(userId, slide, deck.styleFamily, deps));
  // Variant switches are stored on the slide, so the arrangement keeps them.
  const arranged = arrangeDeck(fitted.map((f) => f.slide));
  return {
    deck: { ...deck, slides: arranged.slides },
    statuses: fitted.map((f) => f.status),
    overflowing: fitted.flatMap((f, index) =>
      f.status === "overflow" ? [{ index, paths: f.overflows.map((o) => pathKey(o.path)) }] : [],
    ),
    repeats: arranged.repeats,
    promptVersion: FIT_PROMPT_VERSION,
  };
}
