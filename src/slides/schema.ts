import { z } from "zod";

/**
 * The single slide format. The editor, AI pipeline, quality check and every
 * exporter read this. Limits are hard: content that breaks them is rejected,
 * never squeezed to fit (see PLAN.md §6).
 *
 * Each field carries a description so `z.toJSONSchema()` gives the AI the
 * limits too (Phase 2 structured output).
 */

// ---------------------------------------------------------------------------
// Limits
// ---------------------------------------------------------------------------

export const LIMITS = {
  actionTitleWords: 14,
  titleSlideTitleWords: 10,
  subtitleWords: 20,
  sectionTitleWords: 8,
  bullets: 3,
  denseBullets: 4,
  bulletWords: 15,
  headingWords: 5,
  labelWords: 8,
  statChars: 8,
  takeawayWords: 20,
  quoteWords: 40,
  sourceWords: 20,
  timelineMinSteps: 3,
  timelineMaxSteps: 5,
  chartMaxCategories: 12,
  chartMaxSeries: 4,
  pieMaxSlices: 5,
  notesWords: 300,
  slidesPerDeck: 60,
} as const;

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed === "" ? 0 : trimmed.split(/\s+/).length;
}

/** Non-empty trimmed text with at most `max` words. */
function words(max: number, what: string) {
  return z
    .string()
    .trim()
    .min(1, `${what} is empty`)
    .superRefine((value, ctx) => {
      const n = countWords(value);
      if (n > max) {
        ctx.addIssue({ code: "custom", message: `${what} has ${n} words; max ${max}` });
      }
    })
    .describe(`${what}, at most ${max} words`);
}

function bullets(max: number, min = 1) {
  return z
    .array(words(LIMITS.bulletWords, "Bullet"))
    .min(min, `Needs at least ${min} bullet${min === 1 ? "" : "s"}`)
    .max(max, `At most ${max} bullets`)
    .describe(`${min}–${max} bullets, each at most ${LIMITS.bulletWords} words`);
}

// ---------------------------------------------------------------------------
// Shared fields
// ---------------------------------------------------------------------------

const base = {
  id: z.string().trim().min(1).max(40).describe("Stable slide id, unique in the deck"),
  source: words(LIMITS.sourceWords, "Source line").optional(),
  notes: words(LIMITS.notesWords, "Speaker notes").optional(),
  /** Sentence ids in the source document that back this slide (Phase 2 grounding). */
  sourceRefs: z
    .array(z.number().int().nonnegative())
    .optional()
    .describe("Ids of source-document sentences this slide's facts and numbers come from"),
  /** Fields the user locked against AI changes (src/editor/locks.ts): path keys like "points.1.body", or "*" for the whole slide. */
  locked: z.array(z.string().trim().min(1).max(60)).max(60).optional().describe("Set by the user; never by the AI"),
};

/** Cover, divider and closing slides carry no cited facts, so they have no source line. */
const baseNoSource = { id: base.id, notes: base.notes, sourceRefs: base.sourceRefs, locked: base.locked };

const actionTitle = words(LIMITS.actionTitleWords, "Action title").describe(
  `A full-sentence point, at most ${LIMITS.actionTitleWords} words`,
);

// ---------------------------------------------------------------------------
// Slide types (Phase 1 layouts)
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Layout variants (PLAN.md §7 stage 4). Optional: when absent the layout
// selector (src/slides/layoutSelect.ts) picks one from the content. Stored when
// chosen by the user or by the fit step, so editor and exporters agree.
// ---------------------------------------------------------------------------

export const VARIANTS = {
  statement: ["plain", "emphasis"],
  big_stat: ["side", "stacked"],
  three_points: ["columns", "rows"],
  quote: ["large", "standard"],
} as const;

const variant = <T extends keyof typeof VARIANTS>(type: T) =>
  z.enum(VARIANTS[type]).optional().describe("Layout variant; set by the app, not the writer");

export const TitleSlide = z.object({
  ...baseNoSource,
  type: z.literal("title"),
  title: words(LIMITS.titleSlideTitleWords, "Title"),
  subtitle: words(LIMITS.subtitleWords, "Subtitle").optional(),
  presenter: words(LIMITS.labelWords, "Presenter").optional(),
  date: z.string().trim().min(1).max(30).optional(),
});

export const SectionDividerSlide = z.object({
  ...baseNoSource,
  type: z.literal("section_divider"),
  title: words(LIMITS.sectionTitleWords, "Section title"),
  kicker: words(4, "Kicker").optional().describe("Small label above the title, e.g. 'Part 2'"),
});

export const StatementSlide = z.object({
  ...base,
  type: z.literal("statement"),
  variant: variant("statement"),
  title: actionTitle.describe("The one big sentence"),
  support: words(LIMITS.subtitleWords, "Supporting line").optional(),
});

export const BigStatSlide = z.object({
  ...base,
  type: z.literal("big_stat"),
  variant: variant("big_stat"),
  title: actionTitle,
  stat: z.object({
    value: z
      .string()
      .trim()
      .min(1)
      .max(LIMITS.statChars, `Stat value is longer than ${LIMITS.statChars} characters`)
      .describe(`The number, e.g. '52%' or '$4.2M', at most ${LIMITS.statChars} characters`),
    label: words(LIMITS.labelWords, "Stat label"),
  }),
  points: bullets(2, 0).optional(),
});

export const ThreePointsSlide = z.object({
  ...base,
  type: z.literal("three_points"),
  variant: variant("three_points"),
  title: actionTitle,
  points: z
    .array(
      z.object({
        heading: words(LIMITS.headingWords, "Point heading"),
        body: words(LIMITS.bulletWords, "Point body"),
      }),
    )
    .length(3, "Needs exactly 3 points"),
});

const compareColumn = z.object({
  label: words(4, "Column label"),
  points: bullets(LIMITS.denseBullets),
});

export const TwoColumnCompareSlide = z.object({
  ...base,
  type: z.literal("two_column_compare"),
  title: actionTitle,
  left: compareColumn,
  right: compareColumn,
});

export const TimelineSlide = z.object({
  ...base,
  type: z.literal("timeline"),
  title: actionTitle,
  steps: z
    .array(
      z.object({
        label: words(4, "Step label").describe("Date or phase, e.g. 'Q1 2027'"),
        heading: words(LIMITS.headingWords, "Step heading"),
        body: words(12, "Step body").optional(),
      }),
    )
    .min(LIMITS.timelineMinSteps, `Needs at least ${LIMITS.timelineMinSteps} steps`)
    .max(LIMITS.timelineMaxSteps, `At most ${LIMITS.timelineMaxSteps} steps`),
});

export const ChartSchema = z
  .object({
    kind: z.enum(["bar", "column", "line", "pie"]),
    categories: z
      .array(z.string().trim().min(1).max(24))
      .min(2, "Chart needs at least 2 categories")
      .max(LIMITS.chartMaxCategories, `At most ${LIMITS.chartMaxCategories} categories`),
    series: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(30),
          values: z.array(z.number().finite()),
        }),
      )
      .min(1)
      .max(LIMITS.chartMaxSeries, `At most ${LIMITS.chartMaxSeries} series`),
    unit: z.string().trim().max(12).optional().describe("e.g. '%', '$M', 'users'"),
    highlight: z
      .number()
      .int()
      .nonnegative()
      .optional()
      .describe("Index of the category to emphasise"),
  })
  .superRefine((chart, ctx) => {
    chart.series.forEach((s, i) => {
      if (s.values.length !== chart.categories.length) {
        ctx.addIssue({
          code: "custom",
          path: ["series", i, "values"],
          message: `Series '${s.name}' has ${s.values.length} values for ${chart.categories.length} categories`,
        });
      }
    });
    if (chart.kind === "pie") {
      if (chart.categories.length > LIMITS.pieMaxSlices) {
        ctx.addIssue({
          code: "custom",
          path: ["categories"],
          message: `Pie chart takes at most ${LIMITS.pieMaxSlices} slices; use a bar chart`,
        });
      }
      if (chart.series.length !== 1) {
        ctx.addIssue({ code: "custom", path: ["series"], message: "Pie chart takes exactly 1 series" });
      }
      if (chart.series.some((s) => s.values.some((v) => v < 0))) {
        ctx.addIssue({ code: "custom", path: ["series"], message: "Pie chart values can't be negative" });
      }
    }
    if (chart.highlight !== undefined && chart.highlight >= chart.categories.length) {
      ctx.addIssue({ code: "custom", path: ["highlight"], message: "Highlight index is out of range" });
    }
  });

export const ChartTakeawaySlide = z.object({
  ...base,
  type: z.literal("chart_takeaway"),
  title: actionTitle,
  chart: ChartSchema,
  takeaway: words(LIMITS.takeawayWords, "Takeaway"),
});

export const QuoteSlide = z.object({
  ...base,
  type: z.literal("quote"),
  variant: variant("quote"),
  title: actionTitle.optional(),
  quote: words(LIMITS.quoteWords, "Quote"),
  attribution: z.object({
    name: words(6, "Name"),
    role: words(LIMITS.labelWords, "Role").optional(),
  }),
});

export const ClosingAskSlide = z.object({
  ...baseNoSource,
  type: z.literal("closing_ask"),
  title: actionTitle.describe("The ask, as one sentence"),
  points: bullets(LIMITS.bullets, 0).optional(),
  contact: z.string().trim().min(1).max(80).optional().describe("Email, URL or phone"),
});

export const SlideSchema = z.discriminatedUnion("type", [
  TitleSlide,
  SectionDividerSlide,
  StatementSlide,
  BigStatSlide,
  ThreePointsSlide,
  TwoColumnCompareSlide,
  TimelineSlide,
  ChartTakeawaySlide,
  QuoteSlide,
  ClosingAskSlide,
]);

export type Slide = z.infer<typeof SlideSchema>;
export type SlideType = Slide["type"];
export type SlideOfType<T extends SlideType> = Extract<Slide, { type: T }>;
export const SLIDE_TYPES = SlideSchema.options.map((o) => o.shape.type.value) as SlideType[];

// ---------------------------------------------------------------------------
// Deck
// ---------------------------------------------------------------------------

/** The `decks.slides` jsonb column. Empty is allowed (a deck being generated). */
export const SlidesSchema = z
  .array(SlideSchema)
  .max(LIMITS.slidesPerDeck, `At most ${LIMITS.slidesPerDeck} slides per deck`)
  .superRefine((slides, ctx) => {
    const seen = new Set<string>();
    slides.forEach((s, i) => {
      if (seen.has(s.id)) {
        ctx.addIssue({ code: "custom", path: [i, "id"], message: `Duplicate slide id '${s.id}'` });
      }
      seen.add(s.id);
    });
  });

// Phase 1 families; minimal_swiss and bold_startup arrive in Phase 5.
export const StyleFamilySchema = z.enum(["consulting", "editorial_dark"]);
export type StyleFamily = z.infer<typeof StyleFamilySchema>;

export const DeckSchema = z.object({
  title: z.string().trim().min(1).max(120),
  styleFamily: StyleFamilySchema,
  slides: SlidesSchema,
});

export type DeckContent = z.infer<typeof DeckSchema>;
