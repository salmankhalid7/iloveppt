import { describe, expect, it } from "vitest";
import { checkDeck, checkSlide } from "@/quality/checks";
import { SAMPLE_SLIDES } from "@/slides/fixtures";
import { SAMPLE_DECKS } from "@/slides/samples";
import { SlideSchema, StyleFamilySchema, type Slide } from "@/slides/schema";

const parse = (x: unknown) => SlideSchema.parse(x);

describe("code quality checks", () => {
  it("find no errors in any sample deck or gallery slide, in any style", { timeout: 60_000 }, () => {
    for (const { slug, deck } of SAMPLE_DECKS) {
      const errors = checkDeck(deck.slides, deck.styleFamily).filter((i) => i.severity === "error");
      expect(errors, slug).toEqual([]);
    }
    for (const family of StyleFamilySchema.options) {
      for (const s of SAMPLE_SLIDES) expect(checkSlide(s, family).filter((i) => i.severity === "error"), `${family} ${s.id}`).toEqual([]);
    }
  });

  it("catch deliberately broken slides", () => {
    // Within the word limit, but too long for three lines of display type.
    const long = parse({ id: "b1", type: "statement", title: "Our enterprise customers renewed at record rates across every single region this year" });
    expect(checkSlide(long, "consulting")).toEqual([expect.objectContaining({ kind: "overflow", path: "title", severity: "error" })]);

    const repeated: Slide[] = ["a", "b", "c"].map((t, i) => parse({ id: `r${i}`, type: "statement", variant: "plain", title: `Point ${t}` }));
    const kinds = checkDeck(repeated, "consulting").map((i) => i.kind);
    expect(kinds).toContain("layout_repeat");

    const dup = [
      parse({ id: "d1", type: "statement", title: "Revenue doubled after the self-serve launch" }),
      parse({ id: "d2", type: "big_stat", title: "Revenue doubled after the self-serve launch", stat: { value: "2×", label: "revenue" } }),
    ];
    expect(checkDeck(dup, "consulting")).toEqual(expect.arrayContaining([expect.objectContaining({ slideId: "d2", kind: "duplicate", path: "title" })]));
  });

  it("flag numbers not found in the cited sentences", () => {
    const s = parse({ id: "n1", type: "statement", title: "Churn fell to 3% this year", sourceRefs: [0] });
    const issues = checkDeck([s], "consulting", [{ id: 0, text: "Churn fell to 4% this year." }]);
    expect(issues).toEqual([expect.objectContaining({ kind: "unverified_number", message: expect.stringContaining("3%") })]);
  });
});
