import { z } from "zod";
import { countWords, LIMITS, SLIDE_TYPES, StyleFamilySchema, type SlideType } from "@/slides/schema";
import { ungroundedNumbers } from "./grounding";
import type { Sentence } from "./sentences";

/**
 * Stage 1 (brief) and stage 2 (story planner) data, PLAN.md §7.
 */

export const SLIDE_COUNT = { min: 5, max: 20 } as const;

const words = (max: number, what: string) =>
  z
    .string()
    .trim()
    .min(1, `${what} is empty`)
    .refine((s) => countWords(s) <= max, `${what} must be at most ${max} words`);

/** What the user tells us in the "new deck" form (stage 1). */
export const BriefSchema = z.object({
  sourceDocId: z.uuid(),
  audience: words(30, "Audience"),
  goal: words(40, "Goal"),
  slideCount: z.number().int().min(SLIDE_COUNT.min).max(SLIDE_COUNT.max),
  styleFamily: StyleFamilySchema,
});
export type Brief = z.infer<typeof BriefSchema>;

/** How far the planner may stray from the requested slide count. */
export const SLIDE_COUNT_TOLERANCE = 1;

const SlideTypeSchema = z.enum(SLIDE_TYPES as [SlideType, ...SlideType[]]);

/** Slides that state facts must cite their source; these don't have to. */
const NO_CITATION_NEEDED: SlideType[] = ["title", "section_divider", "closing_ask"];

/**
 * The outline schema for one document: sentence ids are limited to the ids
 * that exist, and refinements enforce the story rules. Error messages are
 * written for the model, which gets them back on a retry.
 */
export function outlineSchemaFor(sentences: Sentence[], requestedSlides: number) {
  const maxId = Math.max(1, sentences.length);
  const byId = new Map(sentences.map((s) => [s.id, s]));
  const minSlides = Math.max(SLIDE_COUNT.min, requestedSlides - SLIDE_COUNT_TOLERANCE);
  const maxSlides = Math.min(SLIDE_COUNT.max, requestedSlides + SLIDE_COUNT_TOLERANCE);

  const OutlineSlide = z.object({
    type: SlideTypeSchema.describe("Layout for this slide"),
    title: z
      .string()
      .trim()
      .min(1)
      .describe(
        `The slide's point as one full sentence (at most ${LIMITS.actionTitleWords} words; title slide at most ${LIMITS.titleSlideTitleWords})`,
      ),
    keyPoint: words(35, "keyPoint").describe("What the slide must show or prove, for the writer. At most 35 words."),
    sourceRefs: z
      .array(z.number().int().min(1).max(maxId))
      .max(12)
      .describe("Ids of the source sentences this slide's facts and numbers come from"),
  });

  return z
    .object({
      deckTitle: words(12, "deckTitle").describe("Deck title, at most 12 words"),
      slides: z.array(OutlineSlide).min(minSlides).max(maxSlides),
    })
    .superRefine((outline, ctx) => {
      const { slides } = outline;
      const issue = (path: (string | number)[], message: string) =>
        ctx.addIssue({ code: "custom", path, message });

      if (slides.length < minSlides || slides.length > maxSlides) return; // reported by min/max
      if (slides[0].type !== "title") issue(["slides", 0, "type"], "The first slide must be a title slide");
      if (slides.at(-1)!.type !== "closing_ask") {
        issue(["slides", slides.length - 1, "type"], "The last slide must be closing_ask");
      }

      slides.forEach((s, i) => {
        const at = ["slides", i];
        const limit = s.type === "title" ? LIMITS.titleSlideTitleWords : LIMITS.actionTitleWords;
        const n = countWords(s.title);
        if (n > limit) issue([...at, "title"], `Title has ${n} words; max ${limit} for a ${s.type} slide`);

        if (i > 0 && s.type === slides[i - 1].type) {
          issue([...at, "type"], `Same layout as the slide before (${s.type}); pick a different one`);
        }
        if (s.type === "title" && i !== 0) issue([...at, "type"], "Only the first slide can be a title slide");
        if (s.type === "closing_ask" && i !== slides.length - 1) {
          issue([...at, "type"], "Only the last slide can be closing_ask");
        }

        if (!NO_CITATION_NEEDED.includes(s.type) && s.sourceRefs.length === 0) {
          issue([...at, "sourceRefs"], "Cite at least one source sentence for this slide");
        }
        const cited = s.sourceRefs.map((id) => byId.get(id)).filter((x): x is Sentence => !!x);
        const missing = ungroundedNumbers(`${s.title} ${s.keyPoint}`, cited);
        if (missing.length) {
          issue(
            [...at, "sourceRefs"],
            `Numbers ${missing.join(", ")} don't appear in the cited sentences; cite the sentences they come from or remove them`,
          );
        }
      });

      const titles = slides.map((s) => s.title.toLowerCase());
      titles.forEach((t, i) => {
        if (titles.indexOf(t) !== i) issue(["slides", i, "title"], "Repeats another slide's title");
      });
    });
}

export type Outline = z.infer<ReturnType<typeof outlineSchemaFor>>;
export type OutlineSlide = Outline["slides"][number];
