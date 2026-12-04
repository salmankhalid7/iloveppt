import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  countWords,
  DeckSchema,
  LIMITS,
  SLIDE_TYPES,
  SlideSchema,
  SlidesSchema,
  type Slide,
} from "@/slides/schema";
import { SAMPLE_SLIDES } from "@/slides/fixtures";

const w = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(" ");

const valid = SAMPLE_SLIDES;

function errorsOf(input: unknown) {
  const r = SlideSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => i.message);
}

describe("countWords", () => {
  it("counts words separated by any whitespace", () => {
    expect(countWords("")).toBe(0);
    expect(countWords("   ")).toBe(0);
    expect(countWords(" one  two\nthree\t")).toBe(3);
  });
});

describe("SlideSchema: valid slides", () => {
  it("has an example for every slide type", () => {
    expect(new Set(valid.map((s) => s.type))).toEqual(new Set(SLIDE_TYPES));
  });

  it.each(valid.map((s) => [s.type, s] as const))("accepts a valid %s slide", (_t, slide) => {
    expect(SlideSchema.parse(slide)).toEqual(slide);
  });

  it("trims whitespace from text", () => {
    const s = SlideSchema.parse({ id: "s", type: "statement", title: "  Hello there  " });
    expect(s.title).toBe("Hello there");
  });
});

describe("SlideSchema: hard limits", () => {
  const bigStat = valid[3];
  const threePoints = valid[4];
  const compare = valid[5];
  const timeline = valid[6];
  const chart = valid[7] as Extract<Slide, { type: "chart_takeaway" }>;

  it(`action title: ${LIMITS.actionTitleWords} words ok, 1 more rejected`, () => {
    expect(errorsOf({ ...bigStat, title: w(LIMITS.actionTitleWords) })).toEqual([]);
    expect(errorsOf({ ...bigStat, title: w(LIMITS.actionTitleWords + 1) })).toEqual([
      `Action title has ${LIMITS.actionTitleWords + 1} words; max ${LIMITS.actionTitleWords}`,
    ]);
  });

  it(`title slide title: max ${LIMITS.titleSlideTitleWords} words`, () => {
    expect(errorsOf({ ...valid[0], title: w(LIMITS.titleSlideTitleWords) })).toEqual([]);
    expect(errorsOf({ ...valid[0], title: w(LIMITS.titleSlideTitleWords + 1) })).toHaveLength(1);
  });

  it("rejects empty text", () => {
    expect(errorsOf({ ...bigStat, title: "   " })).toContain("Action title is empty");
  });

  it(`bullet: max ${LIMITS.bulletWords} words`, () => {
    expect(errorsOf({ ...bigStat, points: [w(LIMITS.bulletWords)] })).toEqual([]);
    expect(errorsOf({ ...bigStat, points: [w(LIMITS.bulletWords + 1)] })).toEqual([
      `Bullet has ${LIMITS.bulletWords + 1} words; max ${LIMITS.bulletWords}`,
    ]);
  });

  it(`bullets: max ${LIMITS.bullets} normally, ${LIMITS.denseBullets} on dense layouts`, () => {
    const closing = valid[9];
    expect(errorsOf({ ...closing, points: ["a", "b", "c"] })).toEqual([]);
    expect(errorsOf({ ...closing, points: ["a", "b", "c", "d"] })).toEqual(["At most 3 bullets"]);

    const four = { label: "Today", points: ["a", "b", "c", "d"] };
    expect(errorsOf({ ...compare, left: four })).toEqual([]);
    expect(errorsOf({ ...compare, left: { ...four, points: [...four.points, "e"] } })).toEqual(["At most 4 bullets"]);
    expect(errorsOf({ ...compare, left: { ...four, points: [] } })).toEqual(["Needs at least 1 bullet"]);
  });

  it(`stat value: max ${LIMITS.statChars} characters`, () => {
    expect(errorsOf({ ...bigStat, stat: { value: "$12.5M/y", label: "x" } })).toEqual([]);
    expect(errorsOf({ ...bigStat, stat: { value: "$12.5M/yr", label: "x" } })).toEqual([
      `Stat value is longer than ${LIMITS.statChars} characters`,
    ]);
  });

  it("three_points needs exactly 3 points", () => {
    expect(errorsOf({ ...threePoints, points: threePoints.type === "three_points" ? threePoints.points.slice(0, 2) : [] })).toEqual([
      "Needs exactly 3 points",
    ]);
  });

  it(`timeline: ${LIMITS.timelineMinSteps}–${LIMITS.timelineMaxSteps} steps`, () => {
    const step = { label: "Q1", heading: "Step" };
    expect(errorsOf({ ...timeline, steps: Array(2).fill(step) })).toEqual(["Needs at least 3 steps"]);
    expect(errorsOf({ ...timeline, steps: Array(5).fill(step) })).toEqual([]);
    expect(errorsOf({ ...timeline, steps: Array(6).fill(step) })).toEqual(["At most 5 steps"]);
  });

  it("chart: each series needs one value per category", () => {
    const bad = { ...chart, chart: { ...chart.chart, series: [{ name: "Revenue", values: [1, 2] }] } };
    expect(errorsOf(bad)).toEqual(["Series 'Revenue' has 2 values for 3 categories"]);
  });

  it("chart: pie takes one non-negative series", () => {
    const pie = { ...chart, chart: { ...chart.chart, kind: "pie" as const, highlight: undefined } };
    expect(errorsOf(pie)).toEqual([]);
    expect(
      errorsOf({ ...pie, chart: { ...pie.chart, series: [...pie.chart.series, { name: "Cost", values: [1, 1, 1] }] } }),
    ).toEqual(["Pie chart takes exactly 1 series"]);
    expect(errorsOf({ ...pie, chart: { ...pie.chart, series: [{ name: "x", values: [1, -1, 2] }] } })).toEqual([
      "Pie chart values can't be negative",
    ]);
  });

  it(`chart: pie takes at most ${LIMITS.pieMaxSlices} slices`, () => {
    const cats = ["a", "b", "c", "d", "e", "f"];
    const pie = { kind: "pie" as const, categories: cats, series: [{ name: "x", values: [1, 1, 1, 1, 1, 1] }] };
    expect(errorsOf({ ...chart, chart: pie })).toEqual([
      `Pie chart takes at most ${LIMITS.pieMaxSlices} slices; use a bar chart`,
    ]);
  });

  it("chart: highlight must point at a category", () => {
    expect(errorsOf({ ...chart, chart: { ...chart.chart, highlight: 3 } })).toEqual(["Highlight index is out of range"]);
  });

  it("chart: rejects NaN and Infinity", () => {
    expect(errorsOf({ ...chart, chart: { ...chart.chart, series: [{ name: "r", values: [1, NaN, 2] }] } })).not.toEqual([]);
    expect(errorsOf({ ...chart, chart: { ...chart.chart, series: [{ name: "r", values: [1, Infinity, 2] }] } })).not.toEqual([]);
  });

  it("rejects unknown slide types and missing ids", () => {
    expect(SlideSchema.safeParse({ id: "x", type: "bullets_galore", title: "Hi" }).success).toBe(false);
    expect(SlideSchema.safeParse({ ...bigStat, id: "" }).success).toBe(false);
  });
});

describe("SlidesSchema / DeckSchema", () => {
  it("accepts an empty deck (still generating)", () => {
    expect(SlidesSchema.parse([])).toEqual([]);
  });

  it(`allows ${LIMITS.slidesPerDeck} slides, rejects more`, () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, type: "statement", title: "Point" }));
    expect(SlidesSchema.safeParse(many(LIMITS.slidesPerDeck)).success).toBe(true);
    expect(SlidesSchema.safeParse(many(LIMITS.slidesPerDeck + 1)).success).toBe(false);
  });

  it("rejects duplicate slide ids", () => {
    const r = SlidesSchema.safeParse([valid[2], { ...valid[3], id: valid[2].id }]);
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toBe("Duplicate slide id 's3'");
    expect(r.error?.issues[0].path).toEqual([1, "id"]);
  });

  it("validates a whole deck", () => {
    expect(DeckSchema.parse({ title: "Board update", styleFamily: "consulting", slides: valid }).slides).toHaveLength(valid.length);
    expect(DeckSchema.safeParse({ title: "x", styleFamily: "comic_sans", slides: [] }).success).toBe(false);
  });

  it("exports to JSON Schema for AI structured output, with limits in descriptions", () => {
    const json = JSON.stringify(z.toJSONSchema(SlideSchema));
    expect(json).toContain("at most 14 words");
    for (const t of SLIDE_TYPES) expect(json).toContain(`"const":"${t}"`);
  });
});
