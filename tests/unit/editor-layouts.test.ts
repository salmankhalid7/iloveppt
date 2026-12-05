import { describe, expect, it } from "vitest";
import { keepsAllText, layoutOptions } from "@/editor/layouts";
import { SAMPLE_SLIDES } from "@/slides/fixtures";
import { SAMPLE_DECKS } from "@/slides/samples";
import { SlideSchema, type Slide } from "@/slides/schema";

const all: Slide[] = [...SAMPLE_SLIDES, ...SAMPLE_DECKS.flatMap((d) => d.deck.slides)];
const parse = (x: unknown) => SlideSchema.parse(x);

describe("layoutOptions", () => {
  it("lists the current layout first and only valid slides that keep all the text", () => {
    for (const slide of all) {
      const opts = layoutOptions(slide);
      expect(opts[0].current).toBe(true);
      expect(opts.filter((o) => o.current)).toHaveLength(1);
      expect(new Set(opts.map((o) => o.key)).size).toBe(opts.length);
      for (const o of opts) {
        expect(SlideSchema.safeParse(o.slide).success).toBe(true);
        expect(o.slide.id).toBe(slide.id);
        expect(keepsAllText(slide, o.slide)).toBe(true);
      }
    }
  });

  it("offers variants that fit the content", () => {
    const st = parse({ id: "s1", type: "statement", title: "We doubled revenue" });
    expect(layoutOptions(st).map((o) => o.key)).toEqual(["statement:plain", "statement:emphasis", "closing_ask"]);
    const longStat = parse({ id: "s1", type: "big_stat", title: "Big", stat: { value: "$12.5M/y", label: "revenue" }, points: ["a b"] });
    expect(layoutOptions(longStat).map((o) => o.key)).toEqual(["big_stat:stacked"]);
  });

  it("converts three points to a timeline and back", () => {
    const tp = parse({
      id: "s4",
      type: "three_points",
      title: "Three moves",
      source: "Plan",
      points: [
        { heading: "Hire", body: "Two engineers" },
        { heading: "Ship", body: "The beta" },
        { heading: "Sell", body: "To ten customers" },
      ],
    });
    const tl = layoutOptions(tp).find((o) => o.slide.type === "timeline")!.slide;
    expect(tl).toMatchObject({ type: "timeline", source: "Plan", steps: [{ label: "Step 1", heading: "Hire" }, {}, {}] });
    expect(layoutOptions(tl).some((o) => o.slide.type === "three_points")).toBe(true);
  });

  it("hides conversions that would drop text", () => {
    const withSource = parse({ id: "s1", type: "statement", title: "We doubled revenue", source: "Q3 report" });
    expect(layoutOptions(withSource).some((o) => o.slide.type === "closing_ask")).toBe(false);
    const tl = parse({
      id: "s1",
      type: "timeline",
      title: "Roadmap",
      steps: [
        { label: "Q1", heading: "Hire", body: "x" },
        { label: "Q2", heading: "Ship", body: "y" },
        { label: "Q3", heading: "Sell", body: "z" },
      ],
    });
    expect(layoutOptions(tl).some((o) => o.slide.type === "three_points")).toBe(false);
  });
});
