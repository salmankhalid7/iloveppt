import { carryLocks } from "@/editor/locks";
import { fittingVariants, resolveVariant } from "@/slides/layoutSelect";
import { SlideSchema, VARIANTS, type Slide, type SlideType } from "@/slides/schema";

/**
 * Layout switching (PLAN.md Phase 4). A slide can switch to another variant
 * of its type that fits its content, or to another slide type when its text
 * carries over without losing anything. Only those options are offered.
 */

export const TYPE_LABELS: Record<SlideType, string> = {
  title: "Title",
  section_divider: "Section divider",
  statement: "Statement",
  big_stat: "Big number",
  three_points: "Three points",
  two_column_compare: "Comparison",
  timeline: "Timeline",
  chart_takeaway: "Chart",
  quote: "Quote",
  closing_ask: "Closing ask",
  agenda: "Agenda",
  problem_solution: "Problem and solution",
  process_steps: "Process steps",
  market_size: "Market size",
  pricing_tiers: "Pricing",
};

const VARIANT_LABELS: Record<string, string> = {
  plain: "plain",
  emphasis: "emphasis",
  side: "side by side",
  stacked: "stacked",
  columns: "columns",
  rows: "rows",
  large: "large",
  standard: "standard",
};

export interface LayoutOption {
  /** "type" or "type:variant". */
  key: string;
  label: string;
  slide: Slide;
  current: boolean;
}

type Loose = Record<string, unknown>;

/** Fields every slide keeps across a type change. */
const keep = (s: Slide): Loose => ({ id: s.id, notes: s.notes, sourceRefs: s.sourceRefs, locked: s.locked });

/** Type conversions that can carry text across. The lossless check below decides if one is offered. */
const CONVERSIONS: { [T in SlideType]?: Partial<Record<SlideType, (s: Extract<Slide, { type: T }>) => Loose>> } = {
  statement: {
    closing_ask: (s) => ({ ...keep(s), type: "closing_ask", title: s.title, points: s.support ? [s.support] : undefined }),
  },
  closing_ask: {
    statement: (s) => ({ ...keep(s), type: "statement", title: s.title, support: s.points?.[0] }),
  },
  title: {
    section_divider: (s) => ({ ...keep(s), type: "section_divider", title: s.title, kicker: s.subtitle }),
  },
  section_divider: {
    title: (s) => ({ ...keep(s), type: "title", title: s.title, subtitle: s.kicker }),
  },
  three_points: {
    process_steps: (s) => ({ ...keep(s), type: "process_steps", title: s.title, source: s.source, steps: s.points.map((p) => ({ heading: p.heading, body: p.body })) }),
    timeline: (s) => ({
      ...keep(s),
      type: "timeline",
      title: s.title,
      source: s.source,
      steps: s.points.map((p, i) => ({ label: `Step ${i + 1}`, heading: p.heading, body: p.body })),
    }),
  },
  process_steps: {
    three_points: (s) => ({ ...keep(s), type: "three_points", title: s.title, source: s.source, points: s.steps.map((st) => ({ heading: st.heading, body: st.body })) }),
  },
  timeline: {
    three_points: (s) => ({
      ...keep(s),
      type: "three_points",
      title: s.title,
      source: s.source,
      points: s.steps.map((st) => ({ heading: st.heading, body: st.body ?? "" })),
    }),
  },
};

/** Labels the app made up ("Step 2") don't count as the user's text. */
const GENERATED = /^Step \d+$/;

/** Every piece of visible text on a slide (not ids or settings). */
export function slideTexts(slide: Slide): string[] {
  const out: string[] = [];
  const walk = (node: unknown, key?: string) => {
    if (typeof node === "string") {
      if (!["id", "type", "variant", "notes"].includes(key ?? "") && !GENERATED.test(node)) out.push(node);
    } else if (Array.isArray(node)) node.forEach((n) => walk(n, key));
    else if (node && typeof node === "object") for (const [k, v] of Object.entries(node)) walk(v, k);
  };
  walk(slide);
  return out;
}

/** True when every text of `from` is still on `to` (as many times). */
export function keepsAllText(from: Slide, to: Slide): boolean {
  const left = slideTexts(to);
  for (const t of slideTexts(from)) {
    const i = left.indexOf(t);
    if (i === -1) return false;
    left.splice(i, 1);
  }
  return true;
}

function convert(slide: Slide, to: SlideType): Slide | null {
  const fn = (CONVERSIONS[slide.type] as Record<string, (s: Slide) => Loose> | undefined)?.[to];
  if (!fn) return null;
  const raw = Object.fromEntries(Object.entries(fn(slide)).filter(([, v]) => v !== undefined));
  const parsed = SlideSchema.safeParse(raw);
  return parsed.success && keepsAllText(slide, parsed.data) ? carryLocks(slide, parsed.data) : null;
}

const label = (type: SlideType, variant?: string) => (variant ? `${TYPE_LABELS[type]}, ${VARIANT_LABELS[variant]}` : TYPE_LABELS[type]);

/** The layouts this slide can switch to (its current one first). */
export function layoutOptions(slide: Slide): LayoutOption[] {
  const current = resolveVariant(slide);
  const out: LayoutOption[] = [];
  const add = (s: Slide) => {
    const v = resolveVariant(s);
    out.push({ key: v ? `${s.type}:${v}` : s.type, label: label(s.type, v), slide: s, current: s.type === slide.type && v === current });
  };

  if (slide.type in VARIANTS) {
    const fits = fittingVariants(slide);
    // Current first, then the others that fit.
    for (const v of [current, ...fits.filter((f) => f !== current)]) add({ ...slide, variant: v } as Slide);
  } else {
    add(slide);
  }
  for (const to of Object.keys(CONVERSIONS[slide.type] ?? {}) as SlideType[]) {
    const s = convert(slide, to);
    if (s) add(s);
  }
  return out;
}
