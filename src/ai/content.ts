import "server-only";
import { z } from "zod";
import { arrangeDeck } from "@/slides/layoutSelect";
import { DeckSchema, SlideSchema, type DeckContent, type Slide, type SlideType, type StyleFamily } from "@/slides/schema";
import { AiOutputError, AiRefusalError, generateStructured, type AiDeps } from "./client";
import { slideFactText, ungroundedNumbers } from "./grounding";
import type { Outline, OutlineSlide } from "./outline";
import { CONTENT_PROMPT_VERSION, CONTENT_SYSTEM, contentUserPrompt, type SlideContext } from "./prompts/content";
import type { Sentence } from "./sentences";

/**
 * Stage 3: content writer (PLAN.md §7). One cheap-model call per slide, run in
 * parallel. The planner's layout and title are kept as-is; the writer fills
 * the remaining fields of that layout's schema.
 */

/** How many slide calls run at once (keeps us clear of rate limits). */
export const WRITE_CONCURRENCY = 5;
/** Sentences either side of each cited one, so the writer has context. */
const CONTEXT_WINDOW = 1;

function layoutSchema(type: SlideType) {
  const option = SlideSchema.options.find((o) => o.shape.type.value === type);
  if (!option) throw new Error(`Unknown slide type ${type}`);
  return option as unknown as z.ZodObject<z.ZodRawShape>;
}

/** The sentences a slide's writer sees: the plan's citations plus neighbours. */
export function sentencesForSlide(plan: OutlineSlide, all: Sentence[]): Sentence[] {
  const ids = new Set<number>();
  for (const id of plan.sourceRefs) {
    for (let k = id - CONTEXT_WINDOW; k <= id + CONTEXT_WINDOW; k++) if (k >= 1 && k <= all.length) ids.add(k);
  }
  return [...ids].sort((a, b) => a - b).map((id) => all[id - 1]);
}

/**
 * Schema for what the writer returns for one planned slide: the layout's own
 * fields minus id/type/title (we set those), with sourceRefs limited to the
 * sentences it was shown, and every number grounded in what it cites.
 */
export function writerSchemaFor(plan: OutlineSlide, available: Sentence[]) {
  const byId = new Map(available.map((s) => [s.id, s]));
  const ids = available.map((s) => s.id);
  const refs = ids.length
    ? z.array(z.number().int().refine((id) => byId.has(id), "Cite only the sentence ids you were given")).max(12)
    : z.array(z.number().int()).max(0);

  // id/type/title are fixed by the plan; variant is chosen by the layout selector; locks are the user's.
  const shape = layoutSchema(plan.type);
  return shape
    .omit({ id: true, type: true, title: true, locked: true, ...("variant" in shape.shape ? { variant: true } : {}) })
    .extend({ sourceRefs: refs.describe("Ids of the sentences this slide's content comes from") })
    .superRefine((value, ctx) => {
      const cited = (value.sourceRefs as number[]).map((id) => byId.get(id)).filter((s): s is Sentence => !!s);
      const missing = ungroundedNumbers(slideFactText(value), cited);
      if (missing.length) {
        ctx.addIssue({
          code: "custom",
          path: ["sourceRefs"],
          message: `Numbers ${missing.join(", ")} aren't in the cited sentences; cite where they come from or remove them`,
        });
      }
    });
}

export interface WrittenSlide {
  slide: Slide;
  /** True when the writer failed and a plain fallback slide was used instead. */
  fallback: boolean;
  costUsd: number;
}

/**
 * A plain slide that keeps the planned point when the writer can't produce a
 * valid one. Its title was already validated by the planner.
 */
export function fallbackSlide(id: string, plan: OutlineSlide): Slide {
  const keepType = plan.type === "title" || plan.type === "section_divider" || plan.type === "closing_ask";
  return SlideSchema.parse({
    id,
    type: keepType ? plan.type : "statement",
    title: plan.title,
    ...(keepType ? {} : { sourceRefs: plan.sourceRefs }),
  });
}

export async function writeSlide(
  userId: string,
  ctx: SlideContext,
  plan: OutlineSlide,
  allSentences: Sentence[],
  deps?: AiDeps,
): Promise<WrittenSlide> {
  const id = `s${ctx.index + 1}`;
  const available = sentencesForSlide(plan, allSentences);
  try {
    const result = await generateStructured(
      {
        userId,
        action: "content",
        tier: "cheap",
        schema: writerSchemaFor(plan, available),
        system: CONTENT_SYSTEM,
        prompt: contentUserPrompt(ctx, plan, available),
      },
      deps,
    );
    const written = result.data as Record<string, unknown> & { sourceRefs: number[] };
    const sourceRefs = [...new Set([...plan.sourceRefs, ...written.sourceRefs])].sort((a, b) => a - b);
    const slide = SlideSchema.parse({ ...written, id, type: plan.type, title: plan.title, sourceRefs });
    return { slide, fallback: false, costUsd: result.costUsd };
  } catch (err) {
    // The model couldn't produce a valid slide even after a retry, or declined:
    // keep the deck whole with a plain slide the user can edit or regenerate.
    if (err instanceof AiOutputError || err instanceof AiRefusalError) {
      // The failed attempts' real cost is already in usage_events.
      return { slide: fallbackSlide(id, plan), fallback: true, costUsd: 0 };
    }
    throw err; // auth, network, outage: fail the whole generation
  }
}

/** Run `fn` over `items` with at most `limit` in flight, keeping order. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export interface WrittenDeck {
  deck: DeckContent;
  /** Indexes of slides that fell back to a plain layout. */
  fallbacks: number[];
  /** Indexes of slides that still repeat the previous slide's layout. */
  repeats: number[];
  costUsd: number;
  promptVersion: string;
}

export async function writeSlides(
  userId: string,
  brief: { audience: string; goal: string; styleFamily: StyleFamily },
  outline: Outline,
  sentences: Sentence[],
  deps?: AiDeps,
  onProgress?: (done: number, total: number) => void | Promise<void>,
): Promise<WrittenDeck> {
  const outlineTitles = outline.slides.map((s) => s.title);
  let done = 0;
  const written = await mapLimit(outline.slides, WRITE_CONCURRENCY, async (plan, index) => {
    const slide = await writeSlide(userId, { deckTitle: outline.deckTitle, audience: brief.audience, goal: brief.goal, outlineTitles, index }, plan, sentences, deps);
    await onProgress?.(++done, outline.slides.length);
    return slide;
  });

  // Stage 4: pick each slide's layout variant; avoid the same layout twice in a row.
  const arranged = arrangeDeck(written.map((w) => w.slide));
  const deck = DeckSchema.parse({
    title: outline.deckTitle,
    styleFamily: brief.styleFamily,
    slides: arranged.slides,
  });
  return {
    deck,
    fallbacks: written.flatMap((w, i) => (w.fallback ? [i] : [])),
    repeats: arranged.repeats,
    costUsd: Number(written.reduce((sum, w) => sum + w.costUsd, 0).toFixed(6)),
    promptVersion: CONTENT_PROMPT_VERSION,
  };
}
