import { LIMITS, type SlideType } from "@/slides/schema";
import type { OutlineSlide } from "../outline";
import { formatNumbered, type Sentence } from "../sentences";

/** Stage 3: content writer. Bump when the text changes. */
export const CONTENT_PROMPT_VERSION = "content-v1";

/** Stable across every slide of every deck, so it is cached. */
export const CONTENT_SYSTEM = `You write the content of one presentation slide. The slide's point (its title) and layout are already decided; you fill in the rest of the fields for that layout, and a design system handles all visual styling.

Rules:
- Use only facts from the numbered source sentences you are given. Never invent numbers, names, dates, quotes or results.
- Every number you write must appear in a sentence you list in sourceRefs. Copy numbers exactly; you may change the unit's scale (1,300,000 → 1.3 with unit "$M").
- Respect every word and item limit in the field descriptions. Shorter is better: a slide is read in seconds.
- Write plain, specific language. No filler ("In today's fast-paced world"), no hype, no emoji, no markdown.
- Bullets are fragments, not sentences: no full stop at the end, start with the key word.
- Don't repeat the title in the body; support it.
- Write in the language of the source.
- sourceRefs lists the ids of every sentence your content relies on.
- Leave optional fields out rather than padding them.`;

/** Extra guidance per layout, on top of the field descriptions in the schema. */
const LAYOUT_GUIDE: Record<SlideType, string> = {
  title: `subtitle: who it's for or what it covers. presenter and date only if the source states them.`,
  section_divider: `kicker: a short label like "Part 2", or omit it.`,
  statement: `support: one supporting line, or omit it.`,
  big_stat: `stat.value is the number exactly as a reader should see it, at most ${LIMITS.statChars} characters ("52%", "$1.3M", "3.5×"). stat.label says what it measures. points add context, at most 2.`,
  three_points: `Exactly three parallel points: same grammatical shape, short heading, one-line body.`,
  two_column_compare: `left is the old way / the alternative, right is the recommended side. Bullets in the two columns should correspond where possible.`,
  timeline: `3 to 5 steps in order. label is a date or phase from the source.`,
  chart_takeaway: `Pick the chart kind that fits: column for comparing a few categories or periods, bar for ranking named items, line for a trend over 4+ periods, pie only for parts of a whole (max ${LIMITS.pieMaxSlices} slices). Every value must come from the source. Set highlight to the category the title is about. takeaway is the one insight the chart proves.`,
  quote: `quote must be copied word for word from the source. attribution.name is who said it as the source names them (a role is fine if no name is given).`,
  closing_ask: `points: what the audience gets or must decide, at most ${LIMITS.bullets}. contact only if the source gives one.`,
  agenda: `3 to ${LIMITS.agendaMaxItems} items in the order the deck covers them; heading is a short topic, detail an optional one-line note.`,
  problem_solution: `problem.text states the pain plainly; solution.text answers it directly. Labels are short, like "The problem" and "Our answer".`,
  process_steps: `3 or 4 steps in order, same grammatical shape; heading is the action, body one line on how.`,
  market_size: `Exactly three tiers, largest first: total market, serviceable market, obtainable market. value is the figure exactly as the source gives it (at most ${LIMITS.statChars} characters). label names the tier.`,
  pricing_tiers: `2 or 3 plans from the source with their real prices; features are short noun phrases. Set highlight to the plan the deck recommends, if any.`,
};

export interface SlideContext {
  deckTitle: string;
  audience: string;
  goal: string;
  /** All planned titles, so the writer knows what neighbouring slides cover. */
  outlineTitles: string[];
  index: number;
}

export function contentUserPrompt(ctx: SlideContext, plan: OutlineSlide, sentences: Sentence[]): string {
  const outline = ctx.outlineTitles.map((t, i) => `${i === ctx.index ? "→" : " "} ${i + 1}. ${t}`).join("\n");
  return `Deck: ${ctx.deckTitle}
Audience: ${ctx.audience}
Goal: ${ctx.goal}

Deck outline (→ marks this slide):
${outline}

This slide
Layout: ${plan.type}
Title (fixed, don't rewrite): ${plan.title}
What it must show: ${plan.keyPoint}
Layout notes: ${LAYOUT_GUIDE[plan.type]}

Source sentences you may use:
<source>
${sentences.length ? formatNumbered(sentences) : "(none: this slide carries no facts)"}
</source>`;
}
