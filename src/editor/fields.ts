import { carryLocks } from "@/editor/locks";
import { LIMITS, SlideSchema, countWords, type Slide, type SlideType } from "@/slides/schema";

/**
 * Inline text editing (PLAN.md Phase 4): which text fields a slide has, their
 * limits for the live counter, and applying an edit. The limits mirror
 * `src/slides/schema.ts`; a test checks every field against the schema, and
 * the schema has the final say when an edit is applied.
 */

export type FieldPath = (string | number)[];

export const pathKey = (path: FieldPath) => path.join(".");

export interface FieldLimit {
  label: string;
  unit: "words" | "characters";
  max: number;
  /** What emptying the field does: drop the optional field, drop the list item, or nothing (required). */
  empty: "remove" | "remove_item" | "required";
}

const w = (label: string, max: number, empty: FieldLimit["empty"] = "required"): FieldLimit => ({ label, unit: "words", max, empty });
const ch = (label: string, max: number, empty: FieldLimit["empty"] = "required"): FieldLimit => ({ label, unit: "characters", max, empty });

const ACTION_TITLE = w("Action title", LIMITS.actionTitleWords);
const SOURCE = w("Source line", LIMITS.sourceWords, "remove");

/** Limits by slide type and path pattern ("*" for a list index). */
const FIELDS: { [T in SlideType]: Record<string, FieldLimit> } = {
  title: {
    title: w("Title", LIMITS.titleSlideTitleWords),
    subtitle: w("Subtitle", LIMITS.subtitleWords, "remove"),
    presenter: w("Presenter", LIMITS.labelWords, "remove"),
    date: ch("Date", 30, "remove"),
  },
  section_divider: {
    title: w("Section title", LIMITS.sectionTitleWords),
    kicker: w("Kicker", 4, "remove"),
  },
  statement: {
    title: w("Statement", LIMITS.actionTitleWords),
    support: w("Supporting line", LIMITS.subtitleWords, "remove"),
    source: SOURCE,
  },
  big_stat: {
    title: ACTION_TITLE,
    "stat.value": ch("Stat", LIMITS.statChars),
    "stat.label": w("Stat label", LIMITS.labelWords),
    "points.*": w("Point", LIMITS.bulletWords, "remove_item"),
    source: SOURCE,
  },
  three_points: {
    title: ACTION_TITLE,
    "points.*.heading": w("Point heading", LIMITS.headingWords),
    "points.*.body": w("Point text", LIMITS.bulletWords),
    source: SOURCE,
  },
  two_column_compare: {
    title: ACTION_TITLE,
    "left.label": w("Column label", 4),
    "right.label": w("Column label", 4),
    "left.points.*": w("Bullet", LIMITS.bulletWords, "remove_item"),
    "right.points.*": w("Bullet", LIMITS.bulletWords, "remove_item"),
    source: SOURCE,
  },
  timeline: {
    title: ACTION_TITLE,
    "steps.*.label": w("Step label", 4),
    "steps.*.heading": w("Step heading", LIMITS.headingWords),
    "steps.*.body": w("Step text", 12, "remove"),
    source: SOURCE,
  },
  chart_takeaway: {
    title: ACTION_TITLE,
    takeaway: w("Takeaway", LIMITS.takeawayWords),
    source: SOURCE,
  },
  quote: {
    title: w("Action title", LIMITS.actionTitleWords, "remove"),
    quote: w("Quote", LIMITS.quoteWords),
    "attribution.name": w("Name", 6),
    "attribution.role": w("Role", LIMITS.labelWords, "remove"),
    source: SOURCE,
  },
  closing_ask: {
    title: w("The ask", LIMITS.actionTitleWords),
    "points.*": w("Point", LIMITS.bulletWords, "remove_item"),
    contact: ch("Contact", 80, "remove"),
  },
  agenda: {
    title: w("Agenda title", LIMITS.sectionTitleWords),
    "items.*.heading": w("Agenda item", LIMITS.headingWords),
    "items.*.detail": w("Agenda detail", 12, "remove"),
  },
  problem_solution: {
    title: ACTION_TITLE,
    "problem.label": w("Problem label", 4),
    "problem.text": w("Problem", LIMITS.subtitleWords),
    "solution.label": w("Solution label", 4),
    "solution.text": w("Solution", LIMITS.subtitleWords),
    source: SOURCE,
  },
  process_steps: {
    title: ACTION_TITLE,
    "steps.*.heading": w("Step heading", LIMITS.headingWords),
    "steps.*.body": w("Step text", 12),
    source: SOURCE,
  },
  market_size: {
    title: ACTION_TITLE,
    "tiers.*.value": ch("Market size", LIMITS.statChars),
    "tiers.*.label": w("Market label", 4),
    "tiers.*.detail": w("Market detail", 12, "remove"),
    source: SOURCE,
  },
  pricing_tiers: {
    title: ACTION_TITLE,
    "tiers.*.name": w("Plan name", 3),
    "tiers.*.price": ch("Price", 10),
    "tiers.*.period": w("Price period", 3, "remove"),
    "tiers.*.features.*": w("Feature", LIMITS.labelWords, "remove_item"),
    source: SOURCE,
  },
};

const pattern = (path: FieldPath) => path.map((p) => (typeof p === "number" ? "*" : p)).join(".");

export function limitFor(type: SlideType, path: FieldPath): FieldLimit | undefined {
  return FIELDS[type][pattern(path)];
}

export function getField(slide: Slide, path: FieldPath): unknown {
  return path.reduce<unknown>((node, key) => (node == null ? undefined : (node as Record<string | number, unknown>)[key]), slide);
}

/** Every text field the slide has right now (for tests and tooling). */
export function editablePaths(slide: Slide): FieldPath[] {
  const out: FieldPath[] = [];
  const walk = (node: unknown, path: FieldPath) => {
    if (typeof node === "string") {
      if (limitFor(slide.type, path)) out.push(path);
    } else if (Array.isArray(node)) {
      node.forEach((child, i) => walk(child, [...path, i]));
    } else if (node && typeof node === "object") {
      for (const [k, v] of Object.entries(node)) walk(v, [...path, k]);
    }
  };
  walk(slide, []);
  return out;
}

/** Text as typed → stored text: one line, single spaces, real hyphens (layouts show U+2011). */
export function normalizeText(text: string): string {
  return text.replace(/‑/g, "-").replace(/\s+/g, " ").trim();
}

export function countUnits(text: string, unit: FieldLimit["unit"]): number {
  const t = normalizeText(text);
  return unit === "words" ? countWords(t) : t.length;
}

export interface FieldMeter {
  label: string;
  unit: FieldLimit["unit"];
  count: number;
  max: number;
  state: "ok" | "near" | "over" | "empty";
}

/** The live counter while typing. */
export function meter(type: SlideType, path: FieldPath, text: string): FieldMeter | undefined {
  const limit = limitFor(type, path);
  if (!limit) return undefined;
  const count = countUnits(text, limit.unit);
  const state =
    count > limit.max ? "over" : count === 0 && limit.empty === "required" ? "empty" : count >= limit.max - (limit.unit === "words" ? 1 : 2) ? "near" : "ok";
  return { label: limit.label, unit: limit.unit, count, max: limit.max, state };
}

export type ApplyResult = { ok: true; slide: Slide; changed: boolean } | { ok: false; message: string };

/**
 * Apply an edited field. Emptying an optional field removes it; emptying a
 * bullet removes the bullet. The result is validated with the slide schema,
 * so nothing over the limits is ever stored.
 */
export function applyField(slide: Slide, path: FieldPath, raw: string): ApplyResult {
  const limit = limitFor(slide.type, path);
  if (!limit) return { ok: false, message: "This text can't be edited here." };
  const text = normalizeText(raw);
  if (getField(slide, path) === text) return { ok: true, slide, changed: false };

  const next = structuredClone(slide) as Record<string | number, unknown>;
  const parent = path.slice(0, -1).reduce<Record<string | number, unknown>>((node, k) => node[k] as Record<string | number, unknown>, next);
  const last = path[path.length - 1];

  if (text === "" && limit.empty === "remove") {
    delete parent[last];
  } else if (text === "" && limit.empty === "remove_item" && Array.isArray(parent)) {
    parent.splice(last as number, 1);
  } else if (text === "") {
    return { ok: false, message: `${limit.label} can't be empty.` };
  } else {
    const n = countUnits(text, limit.unit);
    if (n > limit.max) {
      return { ok: false, message: `${limit.label} has ${n} ${limit.unit}; the limit is ${limit.max}. Shorten it to save.` };
    }
    parent[last] = text;
  }

  const parsed = SlideSchema.safeParse(next);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  // A removed field or bullet takes its lock with it; later bullets keep theirs.
  return { ok: true, slide: text === "" ? carryLocks(slide, parsed.data, path) : parsed.data, changed: true };
}
