import { LIMITS } from "@/slides/schema";
import { STYLE_FAMILIES } from "@/slides/tokens";
import type { Brief } from "../outline";
import { formatNumbered, type Sentence } from "../sentences";

/**
 * Stage 2: story planner. Bump the version whenever the text changes, so
 * outputs can be traced to the prompt that made them.
 */
export const OUTLINE_PROMPT_VERSION = "outline-v1";

/** Stable across requests, so it is cached. Keep anything per-request out of it. */
export const OUTLINE_SYSTEM = `You plan presentation decks for consultants, agencies and founders. You decide the story; a separate writer fills in each slide and a design system lays it out, so you plan content and structure only.

Plan the deck as a sequence of slides. Each slide makes exactly one point, written as its title: a full sentence a busy reader can understand without the rest of the slide ("Labour is half of warehouse spend and growing fastest", not "Labour costs"). Together the titles should read as the argument of the deck, from the situation, through the evidence, to what the audience should do.

Layouts you can use, and when:
- title: the opening slide only. Title is the deck's promise, at most ${LIMITS.titleSlideTitleWords} words.
- section_divider: a short label that starts a new part of a longer deck (8+ slides). Use sparingly.
- statement: one big sentence with no evidence on the slide. For the core message or a turning point.
- big_stat: one number that carries the point, with up to two supporting lines.
- three_points: exactly three parallel ideas (reasons, steps, pillars).
- two_column_compare: before/after, us/them, option A/option B.
- timeline: 3 to 5 dated or ordered steps.
- chart_takeaway: a comparison or trend across 2+ data points from the source, with one insight.
- quote: a direct quote that appears word for word in the source, with who said it.
- closing_ask: the final slide, a concrete request or next step.
- agenda: what the deck covers, as 3 to ${LIMITS.agendaMaxItems} items; only for decks of 10+ slides, right after the title.
- problem_solution: the pain and the answer, side by side in one slide.
- process_steps: 3 or 4 ordered steps of how something works (no dates; use timeline for dated steps).
- market_size: total, serviceable and obtainable market, when the source gives all three figures.
- pricing_tiers: 2 or 3 plans with prices, when the source gives them.

Rules:
- Use only facts from the numbered source sentences. Never invent numbers, names, quotes or results.
- For every slide except title, section_divider and closing_ask, list in sourceRefs the ids of the sentences its facts come from. Every number in a title or keyPoint must appear in a cited sentence.
- Never use the same layout on two slides in a row. Vary layouts across the deck.
- Use chart_takeaway only when the source has at least two comparable numbers, and quote only when the source contains a real quote.
- Titles are at most ${LIMITS.actionTitleWords} words. No two slides make the same point.
- keyPoint tells the writer what the slide must show, in at most 35 words.
- Write in the language of the source document.`;

export function outlineUserPrompt(brief: Pick<Brief, "audience" | "goal" | "slideCount" | "styleFamily">, sentences: Sentence[]): string {
  return `Plan a ${brief.slideCount}-slide deck.

Audience: ${brief.audience}
Goal: ${brief.goal}
Visual style: ${STYLE_FAMILIES[brief.styleFamily].name}

Source document, one sentence per line, with ids:
<source>
${formatNumbered(sentences)}
</source>`;
}
