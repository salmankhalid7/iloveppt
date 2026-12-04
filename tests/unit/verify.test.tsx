import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { verifySlide } from "@/ai/grounding";
import { splitSentences } from "@/ai/sentences";
import { SlideSchema } from "@/slides/schema";
import { SourcesPanel } from "@/app/decks/[id]/SourcesPanel";

const sentences = splitSentences(
  [
    "Kestrel helps utilities schedule field technicians.", // 1
    "Customers cut idle time by 52% in their first quarter.", // 2
    "The pilot covered 140 utility companies over 90 days.", // 3
    "Revenue reached $1,300,000 in Q4 2026.", // 4
  ].join(" "),
);

const bigStat = (patch: Record<string, unknown> = {}) =>
  SlideSchema.parse({
    id: "s2",
    type: "big_stat",
    title: "Customers cut idle time by 52% in one quarter",
    stat: { value: "52%", label: "less idle time" },
    points: ["Across 140 utilities over 90 days"],
    source: "Pilot data, Q3 2026",
    sourceRefs: [2, 3],
    ...patch,
  });

describe("verifySlide", () => {
  it("links each number to the cited sentence that contains it", () => {
    const v = verifySlide(bigStat(), sentences);
    expect(v.cited.map((s) => s.id)).toEqual([2, 3]);
    expect(v.numbers).toEqual([
      { display: "52%", value: 52, sentenceIds: [2] },
      { display: "140", value: 140, sentenceIds: [3] },
      { display: "90", value: 90, sentenceIds: [3] },
    ]);
    expect(v.unverified).toEqual([]);
  });

  it("flags numbers no cited sentence contains", () => {
    const v = verifySlide(bigStat({ title: "Customers cut idle time by 60% in one quarter" }), sentences);
    expect(v.unverified.map((n) => n.display)).toEqual(["60%"]);
  });

  it("flags a number that is in the document but not in what the slide cites", () => {
    const v = verifySlide(bigStat({ sourceRefs: [2] }), sentences);
    expect(v.unverified.map((n) => n.display)).toEqual(["140", "90"]);
  });

  it("matches across scale and checks chart values", () => {
    const chart = SlideSchema.parse({
      id: "s4",
      type: "chart_takeaway",
      title: "Revenue grew all year",
      chart: { kind: "column", categories: ["Q1", "Q4"], series: [{ name: "Revenue", values: [0.4, 1.3] }], unit: "$M" },
      takeaway: "Self-serve drove the growth",
      sourceRefs: [4],
    });
    const v = verifySlide(chart, sentences);
    expect(v.numbers.find((n) => n.value === 1.3)?.sentenceIds).toEqual([4]);
    expect(v.unverified.map((n) => n.value)).toEqual([0.4]);
  });

  it("ignores metadata and small counts, and ids that don't exist", () => {
    const v = verifySlide(bigStat({ points: ["Three regions"], sourceRefs: [2, 99] }), sentences);
    expect(v.cited.map((s) => s.id)).toEqual([2]);
    expect(v.numbers.map((n) => n.display)).toEqual(["52%"]); // "Q3 2026" in the source caption isn't a claim
  });
});

describe("SourcesPanel", () => {
  const html = (slide: ReturnType<typeof bigStat>) =>
    renderToStaticMarkup(<SourcesPanel slideNumber={2} verification={verifySlide(slide, sentences)} />);

  it("lists cited sentences and verified numbers", () => {
    const out = html(bigStat());
    expect(out).toContain("Sources · 2 sentences · 3 of 3 numbers verified");
    expect(out).toContain("52% → [2]");
    expect(out).toContain("Customers cut idle time by 52% in their first quarter.");
    expect(out).not.toContain("Unverified");
  });

  it("warns about unverified numbers outside the collapsed panel", () => {
    const out = html(bigStat({ title: "Customers cut idle time by 60% in one quarter" }));
    expect(out).toMatch(/role="alert"[\s\S]*Unverified number:[\s\S]*60%/);
    expect(out).toContain("60% → no source");
  });

  it("renders nothing for slides with no sources and no numbers", () => {
    const title = SlideSchema.parse({ id: "s1", type: "title", title: "Field service without idle time" });
    expect(renderToStaticMarkup(<SourcesPanel slideNumber={1} verification={verifySlide(title, sentences)} />)).toBe("");
  });
});
