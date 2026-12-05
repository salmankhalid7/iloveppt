import { describe, expect, it } from "vitest";
import { additionsFor, insertSlide, newSlide, removalsFor, removeItem } from "@/editor/additions";
import { getField } from "@/editor/fields";
import { SLIDE_TYPES, SlideSchema, type Slide } from "@/slides/schema";

const deck = [SlideSchema.parse({ id: "s1", type: "statement", title: "A" }), SlideSchema.parse({ id: "s3", type: "statement", title: "B" })];

describe("new slides", () => {
  it("every type has a valid template with a fresh id", () => {
    for (const type of SLIDE_TYPES) {
      const s = newSlide(type, deck);
      expect(SlideSchema.safeParse(s).success, type).toBe(true);
      expect(s.id).toBe("s4");
    }
  });

  it("inserts after the given slide", () => {
    const s = newSlide("quote", deck);
    expect(insertSlide(deck, s, 0).map((x) => x.id)).toEqual(["s1", "s4", "s3"]);
    expect(insertSlide(deck, s, 1).map((x) => x.id)).toEqual(["s1", "s3", "s4"]);
  });
});

describe("additionsFor", () => {
  it("offers missing optional fields and list items until the limit, each valid", () => {
    for (const type of SLIDE_TYPES) {
      let slide: Slide = newSlide(type, deck);
      // Keep adding until nothing is left: every step stays valid and the focus path exists.
      for (let guard = 0; guard < 20; guard++) {
        const adds = additionsFor(slide);
        if (!adds.length) break;
        slide = adds[0].apply(slide);
        expect(SlideSchema.safeParse(slide).success, type).toBe(true);
        expect(typeof getField(slide, adds[0].path), `${type} ${adds[0].key}`).toBe("string");
      }
      expect(additionsFor(slide)).toEqual([]);
    }
  });

  it("stops at list limits", () => {
    const closing = SlideSchema.parse({ id: "s1", type: "closing_ask", title: "Ask", points: ["a", "b", "c"], contact: "x@y.z" });
    expect(additionsFor(closing)).toEqual([]);
  });
});

describe("timeline steps", () => {
  it("removes steps down to the minimum and moves locks with them", () => {
    let t = newSlide("timeline", deck);
    t = additionsFor(t).find((a) => a.key === "steps")!.apply(t);
    t = SlideSchema.parse({ ...t, locked: ["steps.0.heading", "steps.2", "steps.3.label"] });
    expect(removalsFor(t)).toHaveLength(4);
    const r = removeItem(t, 2);
    expect(r.type === "timeline" && r.steps.map((s) => s.heading)).toEqual(["Start", "Build", "Next"]);
    expect(r.locked).toEqual(["steps.0.heading", "steps.2.label"]);
    expect(removalsFor(r)).toEqual([]);
    expect(removeItem(r, 0)).toBe(r);
  });
});

describe("removing plans", () => {
  it("keeps the highlight on the same plan", () => {
    let p = newSlide("pricing_tiers", deck);
    p = additionsFor(p).find((a) => a.label === "Plan")!.apply(p); // Starter, Pro (highlighted), Business
    const r = removeItem(p, 0);
    expect(r.type === "pricing_tiers" && [r.tiers.map((t) => t.name), r.highlight]).toEqual([["Pro", "Business"], 0]);
    const r2 = removeItem(p, 1);
    expect(r2.type === "pricing_tiers" && r2.highlight).toBeUndefined();
  });
});
