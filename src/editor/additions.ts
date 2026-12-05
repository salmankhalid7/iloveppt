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
  agenda: {
    title: "What we'll cover",
    items: [{ heading: "Where we are" }, { heading: "What we found" }, { heading: "What we propose" }],
  },
  problem_solution: {
    title: "We solve the problem that slows teams down",
    problem: { label: "The problem", text: "What hurts today, said plainly" },
    solution: { label: "Our answer", text: "How we fix it, in one sentence" },
  },
  process_steps: {
    title: "How it works",
    steps: [
      { heading: "First", body: "What happens in this step" },
      { heading: "Then", body: "What happens in this step" },
      { heading: "Finally", body: "What happens in this step" },
    ],
  },
  market_size: {
    title: "The market is large and we can reach a real share of it",
    tiers: [
      { value: "?", label: "Total market" },
      { value: "?", label: "Serviceable market" },
      { value: "?", label: "Obtainable market" },
    ],
  },
  pricing_tiers: {
    title: "Simple pricing that grows with the team",
    tiers: [
      { name: "Starter", price: "?", period: "per month", features: ["What's included"] },
      { name: "Pro", price: "?", period: "per month", features: ["Everything in Starter"] },
    ],
    highlight: 1,
  },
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
  agenda: [listAdd(["items"], "Agenda item", LIMITS.agendaMaxItems, { heading: "Next topic" }, (n) => ["items", n, "heading"])],
  problem_solution: [SOURCE],
  process_steps: [listAdd(["steps"], "Step", 4, { heading: "Next", body: "What happens in this step" }, (n) => ["steps", n, "heading"]), SOURCE],
  market_size: [SOURCE],
  pricing_tiers: [
    listAdd(["tiers"], "Plan", 3, { name: "Business", price: "?", period: "per month", features: ["Everything in Pro"] }, (n) => ["tiers", n, "name"]),
    SOURCE,
  ],
};

/** What can be added to this slide right now. */
export function additionsFor(slide: Slide): Addition[] {
  const out: Addition[] = ADDITIONS[slide.type].map((f) => f(slide)).filter((a): a is Addition => a !== null);
  // Optional parts of list items.
  const push = (a: Addition | null) => a && out.push(a);
  if (slide.type === "timeline") {
    slide.steps.forEach((_, i) => push(fieldAdd(["steps", i, "body"], `Text for step ${i + 1}`, "One line about this step")(slide)));
  } else if (slide.type === "agenda") {
    slide.items.forEach((_, i) => push(fieldAdd(["items", i, "detail"], `Detail for item ${i + 1}`, "One line about this topic")(slide)));
  } else if (slide.type === "market_size") {
    slide.tiers.forEach((t, i) => push(fieldAdd(["tiers", i, "detail"], `Detail for ${t.label}`, "How this figure is worked out")(slide)));
  } else if (slide.type === "pricing_tiers") {
    slide.tiers.forEach((t, i) => {
      push(fieldAdd(["tiers", i, "period"], `Period for ${t.name}`, "per month")(slide));
      push(listAdd(["tiers", i, "features"], `Feature (${t.name})`, 4, "Another feature", (n) => ["tiers", i, "features", n])(slide));
    });
  }
  return out;
}

/** Lists of whole items (not bullets) that can shrink, with their minimum size. */
const REMOVABLE: Partial<Record<Slide["type"], { list: string; min: number; noun: string }>> = {
  timeline: { list: "steps", min: LIMITS.timelineMinSteps, noun: "Step" },
  agenda: { list: "items", min: 3, noun: "Item" },
  process_steps: { list: "steps", min: 3, noun: "Step" },
  pricing_tiers: { list: "tiers", min: 2, noun: "Plan" },
};

export interface Removal {
  index: number;
  label: string;
}

/** Items that can be removed from this slide (bullets go by emptying them instead). */
export function removalsFor(slide: Slide): Removal[] {
  const spec = REMOVABLE[slide.type];
  if (!spec) return [];
  const items = (slide as unknown as Record<string, { heading?: string; name?: string }[]>)[spec.list];
  if (items.length <= spec.min) return [];
  return items.map((it, i) => ({ index: i, label: `${spec.noun} ${i + 1}${it.heading || it.name ? ` (${it.heading ?? it.name})` : ""}` }));
}

/** Remove one item; locks on later items shift up, a pricing highlight follows its plan. */
export function removeItem(slide: Slide, index: number): Slide {
  const spec = REMOVABLE[slide.type];
  if (!spec || !removalsFor(slide).length) return slide;
  const copy = structuredClone(slide) as unknown as Record<string, unknown>;
  const list = copy[spec.list] as unknown[];
  list.splice(index, 1);
  const re = new RegExp(`^${spec.list}\\.(\\d+)(.*)$`);
  const locked = (slide.locked ?? []).flatMap((l) => {
    const m = re.exec(l);
    if (!m) return [l];
    const i = Number(m[1]);
    return i === index ? [] : [i > index ? `${spec.list}.${i - 1}${m[2]}` : l];
  });
  copy.locked = locked.length ? locked : undefined;
  if (slide.type === "pricing_tiers" && slide.highlight !== undefined) {
    copy.highlight = slide.highlight === index ? undefined : slide.highlight > index ? slide.highlight - 1 : slide.highlight;
  }
  return SlideSchema.parse(copy);
}
