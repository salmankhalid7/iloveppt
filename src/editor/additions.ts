import { LIMITS, SlideSchema, type Slide, type SlideType } from "@/slides/schema";
import { nextSlideId } from "@/editor/ops";
import type { FieldPath } from "@/editor/fields";

/**
 * Adding things in the editor: new slides from a starting template, and
 * optional fields or list items a slide doesn't have yet. Placeholder text
 * is obviously placeholder, and every result is schema-valid.
 */

const TEMPLATES: { [T in SlideType]: Record<string, unknown> } = {
  title: { title: "Deck title", subtitle: "Who it's for and why it matters" },
  section_divider: { title: "Section title" },
  statement: { title: "One sentence that makes the point" },
  big_stat: { title: "What this number means for the audience", stat: { value: "?", label: "What the number measures" }, points: ["Why it matters"] },
  three_points: {
    title: "Three things that make the point",
    points: [
      { heading: "First", body: "One line that explains it" },
      { heading: "Second", body: "One line that explains it" },
      { heading: "Third", body: "One line that explains it" },
    ],
  },
  two_column_compare: {
    title: "How the two options compare",
    left: { label: "Today", points: ["What happens now"] },
    right: { label: "With us", points: ["What changes"] },
  },
  timeline: {
    title: "How we get there",
    steps: [
      { label: "Step 1", heading: "Start" },
      { label: "Step 2", heading: "Build" },
      { label: "Step 3", heading: "Launch" },
    ],
  },
  chart_takeaway: {
    title: "What the chart shows",
    chart: { kind: "column", categories: ["A", "B", "C"], series: [{ name: "Value", values: [1, 2, 3] }] },
    takeaway: "The one thing to notice",
  },
  quote: { quote: "What a customer said, in their own words", attribution: { name: "Name" } },
  closing_ask: { title: "What we ask you to do next" },
};

/** A new slide of `type` with placeholder content, and an id not used in the deck. */
export function newSlide(type: SlideType, deck: Slide[]): Slide {
  return SlideSchema.parse({ id: nextSlideId(deck), type, ...TEMPLATES[type] });
}

/** Insert after `index` (or at the end). */
export function insertSlide(deck: Slide[], slide: Slide, index: number): Slide[] {
  const at = Math.min(Math.max(index + 1, 0), deck.length);
  return [...deck.slice(0, at), slide, ...deck.slice(at)];
}

export interface Addition {
  key: string;
  label: string;
  /** The field to focus after adding. */
  path: FieldPath;
  apply(slide: Slide): Slide;
}

const listAdd = (path: FieldPath, label: string, max: number, item: unknown, focus: (n: number) => FieldPath) => (slide: Slide): Addition | null => {
  const list = (path.reduce<unknown>((n, k) => (n as Record<string | number, unknown> | undefined)?.[k], slide) as unknown[] | undefined) ?? [];
  if (list.length >= max) return null;
  return {
    key: path.join("."),
    label,
    path: focus(list.length),
    apply: (s) => {
      const copy = structuredClone(s) as Record<string, unknown>;
      const parent = path.slice(0, -1).reduce<Record<string | number, unknown>>((n, k) => n[k] as Record<string | number, unknown>, copy);
      const last = path[path.length - 1];
      parent[last] = [...((parent[last] as unknown[] | undefined) ?? []), typeof item === "function" ? item(list.length) : item];
      return SlideSchema.parse(copy);
    },
  };
};

const fieldAdd = (path: FieldPath, label: string, text: string) => (slide: Slide): Addition | null => {
  const parent = path.slice(0, -1).reduce<unknown>((n, k) => (n as Record<string | number, unknown> | undefined)?.[k], slide) as Record<string, unknown> | undefined;
  if (!parent || parent[path[path.length - 1] as string] !== undefined) return null;
  return {
    key: path.join("."),
    label,
    path,
    apply: (s) => {
      const copy = structuredClone(s) as Record<string, unknown>;
      const p = path.slice(0, -1).reduce<Record<string | number, unknown>>((n, k) => n[k] as Record<string | number, unknown>, copy);
      p[path[path.length - 1]] = text;
      return SlideSchema.parse(copy);
    },
  };
};

const SOURCE = fieldAdd(["source"], "Source line", "Where the facts come from");

const ADDITIONS: { [T in SlideType]: ((s: Slide) => Addition | null)[] } = {
  title: [fieldAdd(["subtitle"], "Subtitle", "Who it's for and why it matters"), fieldAdd(["presenter"], "Presenter", "Your name"), fieldAdd(["date"], "Date", "Month 2027")],
  section_divider: [fieldAdd(["kicker"], "Kicker", "Part 2")],
  statement: [fieldAdd(["support"], "Supporting line", "One line that backs it up"), SOURCE],
  big_stat: [listAdd(["points"], "Point", 2, "Why it matters", (n) => ["points", n]), SOURCE],
  three_points: [SOURCE],
  two_column_compare: [
    listAdd(["left", "points"], "Bullet (left)", LIMITS.denseBullets, "Another point", (n) => ["left", "points", n]),
    listAdd(["right", "points"], "Bullet (right)", LIMITS.denseBullets, "Another point", (n) => ["right", "points", n]),
    SOURCE,
  ],
  timeline: [
    listAdd(["steps"], "Step", LIMITS.timelineMaxSteps, (n: number) => ({ label: `Step ${n + 1}`, heading: "Next" }), (n) => ["steps", n, "heading"]),
    SOURCE,
  ],
  chart_takeaway: [SOURCE],
  quote: [fieldAdd(["title"], "Action title", "What this quote proves"), fieldAdd(["attribution", "role"], "Role", "Their role"), SOURCE],
  closing_ask: [listAdd(["points"], "Point", LIMITS.bullets, "What happens next", (n) => ["points", n]), fieldAdd(["contact"], "Contact", "you@company.com")],
};

/** What can be added to this slide right now. */
export function additionsFor(slide: Slide): Addition[] {
  const out: Addition[] = ADDITIONS[slide.type].map((f) => f(slide)).filter((a): a is Addition => a !== null);
  // Timeline steps' optional text.
  if (slide.type === "timeline") {
    slide.steps.forEach((step, i) => {
      const a = fieldAdd(["steps", i, "body"], `Text for step ${i + 1}`, "One line about this step")(slide);
      if (a && !step.body) out.push(a);
    });
  }
  return out;
}

/** Timeline steps can be removed down to the minimum (bullets go by emptying them). */
export function canRemoveStep(slide: Slide): boolean {
  return slide.type === "timeline" && slide.steps.length > LIMITS.timelineMinSteps;
}

export function removeStep(slide: Slide, index: number): Slide {
  if (slide.type !== "timeline" || !canRemoveStep(slide)) return slide;
  const next = { ...slide, steps: slide.steps.filter((_, i) => i !== index) };
  // Locks on later steps shift up; the removed step's locks go.
  const locked = (slide.locked ?? []).flatMap((l) => {
    const m = /^steps\.(\d+)(.*)$/.exec(l);
    if (!m) return [l];
    const i = Number(m[1]);
    return i === index ? [] : [i > index ? `steps.${i - 1}${m[2]}` : l];
  });
  return SlideSchema.parse({ ...next, locked: locked.length ? locked : undefined });
}
