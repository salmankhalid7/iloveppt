import { describe, expect, it } from "vitest";
import { additionsFor, canRemoveStep, insertSlide, newSlide, removeStep } from "@/editor/additions";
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
    expect(canRemoveStep(t)).toBe(true);
    const r = removeStep(t, 2);
    expect(r.type === "timeline" && r.steps.map((s) => s.heading)).toEqual(["Start", "Build", "Next"]);
    expect(r.locked).toEqual(["steps.0.heading", "steps.2.label"]);
    expect(canRemoveStep(r)).toBe(false);
    expect(removeStep(r, 0)).toBe(r);
  });
});
