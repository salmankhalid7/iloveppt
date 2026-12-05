import { describe, expect, it } from "vitest";
import {
  canDelete,
  deleteSlide,
  duplicateSlide,
  moveSlide,
  nextSlideId,
  remapReport,
  selectionAfterDelete,
} from "@/editor/ops";
import { SlidesSchema, SlideSchema, type Slide } from "@/slides/schema";

const slide = (id: string, title = `Point ${id}`) => SlideSchema.parse({ id, type: "statement", title });
const deck = ["s1", "s2", "s3", "s4"].map((id) => slide(id));
const ids = (xs: Slide[]) => xs.map((s) => s.id);

describe("moveSlide", () => {
  it("moves forward and back", () => {
    expect(ids(moveSlide(deck, 0, 2))).toEqual(["s2", "s3", "s1", "s4"]);
    expect(ids(moveSlide(deck, 3, 0))).toEqual(["s4", "s1", "s2", "s3"]);
  });

  it("clamps targets and ignores bad input", () => {
    expect(ids(moveSlide(deck, 1, 99))).toEqual(["s1", "s3", "s4", "s2"]);
    expect(ids(moveSlide(deck, 1, -5))).toEqual(["s2", "s1", "s3", "s4"]);
    expect(moveSlide(deck, 7, 0)).toBe(deck);
    expect(moveSlide(deck, 2, 2)).toBe(deck);
  });

  it("never mutates the input", () => {
    const before = ids(deck);
    moveSlide(deck, 0, 3);
    expect(ids(deck)).toEqual(before);
  });
});

describe("duplicateSlide", () => {
  it("inserts a deep copy with a new unique id right after the original", () => {
    const out = duplicateSlide(deck, 1);
    expect(ids(out)).toEqual(["s1", "s2", "s5", "s3", "s4"]);
    expect(out[2]).toMatchObject({ type: "statement", title: "Point s2" });
    expect(SlidesSchema.safeParse(out).success).toBe(true);
  });

  it("copies are independent of the original", () => {
    const withPoints = [SlideSchema.parse({ id: "s1", type: "closing_ask", title: "Ask", points: ["a"] })];
    const out = duplicateSlide(withPoints, 0) as Extract<Slide, { type: "closing_ask" }>[];
    out[1].points!.push("b");
    expect(out[0].points).toEqual(["a"]);
  });

  it("stops at the 60-slide limit", () => {
    const full = Array.from({ length: 60 }, (_, i) => slide(`s${i + 1}`));
    expect(duplicateSlide(full, 0)).toBe(full);
  });

  it("finds a free id even after deletions", () => {
    expect(nextSlideId([slide("s1"), slide("s3"), slide("s4")])).toBe("s5");
    expect(nextSlideId([slide("s2")])).toBe("s3");
  });
});

describe("deleteSlide", () => {
  it("removes one slide and keeps at least one", () => {
    expect(ids(deleteSlide(deck, 1))).toEqual(["s1", "s3", "s4"]);
    const one = [slide("s1")];
    expect(canDelete(one)).toBe(false);
    expect(deleteSlide(one, 0)).toBe(one);
  });

  it("selects the slide that moved into place, or the new last one", () => {
    expect(selectionAfterDelete(4, 1)).toBe(1);
    expect(selectionAfterDelete(4, 3)).toBe(2);
    expect(selectionAfterDelete(2, 0)).toBe(0);
  });
});

describe("remapReport", () => {
  const report = { fallbacks: [1], overflowing: [{ index: 2, paths: ["title"] }], repeats: [3], costUsd: 0.1, seconds: 40, promptVersions: {} };

  it("follows slides to their new positions", () => {
    const after = moveSlide(deck, 1, 3); // s1 s3 s4 s2
    expect(remapReport(report, deck, after)).toMatchObject({ fallbacks: [3], overflowing: [{ index: 1, paths: ["title"] }], repeats: [2] });
  });

  it("drops deleted slides and doesn't flag copies", () => {
    const after = duplicateSlide(deleteSlide(deck, 1), 0); // s1 s5 s3 s4
    const out = remapReport(report, deck, after);
    expect(out.fallbacks).toEqual([]);
    expect(out.overflowing).toEqual([{ index: 2, paths: ["title"] }]);
    expect(out.repeats).toEqual([3]);
    expect(out.costUsd).toBe(0.1);
  });
});
