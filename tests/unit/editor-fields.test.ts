import { describe, expect, it } from "vitest";
import { applyField, editablePaths, getField, limitFor, meter, normalizeText } from "@/editor/fields";
import { SAMPLE_SLIDES } from "@/slides/fixtures";
import { SAMPLE_DECKS } from "@/slides/samples";
import { SLIDE_TYPES, SlideSchema, type Slide } from "@/slides/schema";

const allSlides: Slide[] = [...SAMPLE_SLIDES, ...SAMPLE_DECKS.flatMap((d) => d.deck.slides)];
const of = <T extends Slide["type"]>(type: T) => allSlides.find((s) => s.type === type) as Extract<Slide, { type: T }>;
const wordsOf = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(" ");

describe("field limits match the schema", () => {
  it("covers every slide type", () => {
    const types = new Set(allSlides.map((s) => s.type));
    expect(types.size).toBe(SLIDE_TYPES.length);
  });

  it("accepts text at the limit and refuses one over, for every field on every sample slide", () => {
    for (const slide of allSlides) {
      for (const path of editablePaths(slide)) {
        const limit = limitFor(slide.type, path)!;
        const at = limit.unit === "words" ? wordsOf(limit.max) : "9".repeat(limit.max);
        const over = limit.unit === "words" ? wordsOf(limit.max + 1) : "9".repeat(limit.max + 1);
        const ok = applyField(slide, path, at);
        expect(ok.ok, `${slide.type} ${path.join(".")} at ${limit.max}`).toBe(true);
        // The schema agrees with the counter: the same text one over its limit fails.
        const forced = structuredClone(slide) as Record<string | number, unknown>;
        const parent = path.slice(0, -1).reduce<Record<string | number, unknown>>((n, k) => n[k] as Record<string | number, unknown>, forced);
        parent[path[path.length - 1]] = over;
        expect(SlideSchema.safeParse(forced).success, `${slide.type} ${path.join(".")} over`).toBe(false);
        expect(applyField(slide, path, over).ok).toBe(false);
      }
    }
  });

  it("finds titles, nested fields and list items", () => {
    expect(editablePaths(of("three_points"))).toEqual(
      expect.arrayContaining([["title"], ["points", 0, "heading"], ["points", 2, "body"]]),
    );
    expect(editablePaths(of("chart_takeaway")).some((p) => p[0] === "chart")).toBe(false);
  });
});

describe("applyField", () => {
  it("stores trimmed single-line text with real hyphens", () => {
    const slide = of("statement");
    const r = applyField(slide, ["title"], "  Self‑serve   sign-ups\ndoubled ");
    expect(r).toMatchObject({ ok: true, changed: true });
    expect(r.ok && getField(r.slide, ["title"])).toBe("Self-serve sign-ups doubled");
    expect(normalizeText("a‑b")).toBe("a-b");
  });

  it("reports unchanged text as a no-op", () => {
    const slide = of("statement");
    expect(applyField(slide, ["title"], slide.title)).toMatchObject({ ok: true, changed: false });
  });

  it("explains text over the limit", () => {
    const r = applyField(of("big_stat"), ["stat", "value"], "$12,500,000");
    expect(r).toEqual({ ok: false, message: "Stat has 11 characters; the limit is 8. Shorten it to save." });
  });

  it("removes optional fields and list items when emptied, refuses to empty required ones", () => {
    const statement = { ...of("statement"), support: "Because it works", source: "Q3 report" };
    const r1 = applyField(statement, ["support"], " ");
    expect(r1.ok && "support" in r1.slide).toBe(false);

    const compare = of("two_column_compare");
    const r2 = applyField(compare, ["left", "points", 0], "");
    expect(r2.ok && (r2.slide as typeof compare).left.points).toEqual(compare.left.points.slice(1));

    expect(applyField(statement, ["title"], "")).toEqual({ ok: false, message: "Statement can't be empty." });
  });

  it("keeps the schema's own rules (a compare column needs a bullet)", () => {
    const compare = { ...of("two_column_compare") };
    compare.left = { ...compare.left, points: [compare.left.points[0]] };
    expect(applyField(compare, ["left", "points", 0], "")).toMatchObject({ ok: false });
  });

  it("never mutates the slide it was given", () => {
    const slide = of("timeline");
    const before = JSON.stringify(slide);
    applyField(slide, ["steps", 0, "heading"], "New heading");
    expect(JSON.stringify(slide)).toBe(before);
  });

  it("refuses paths that aren't text fields", () => {
    expect(applyField(of("chart_takeaway"), ["chart", "unit"], "%")).toMatchObject({ ok: false });
    expect(applyField(of("statement"), ["id"], "x")).toMatchObject({ ok: false });
  });
});

describe("meter", () => {
  it("counts as you type and warns near and over the limit", () => {
    expect(meter("statement", ["title"], wordsOf(5))).toMatchObject({ label: "Statement", count: 5, max: 14, state: "ok" });
    expect(meter("statement", ["title"], wordsOf(13))?.state).toBe("near");
    expect(meter("statement", ["title"], wordsOf(15))?.state).toBe("over");
    expect(meter("statement", ["title"], " ")?.state).toBe("empty");
    expect(meter("statement", ["support"], "")?.state).toBe("ok");
    expect(meter("big_stat", ["stat", "value"], "$4.2M")).toMatchObject({ unit: "characters", count: 5, max: 8 });
  });
});
