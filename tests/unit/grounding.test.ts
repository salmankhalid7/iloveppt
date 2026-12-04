import { describe, expect, it } from "vitest";
import { findNumbers, needsSource, ungroundedNumbers } from "@/ai/grounding";
import { formatNumbered, splitSentences } from "@/ai/sentences";

describe("splitSentences", () => {
  it("numbers sentences from 1", () => {
    expect(splitSentences("Revenue grew. Costs fell! Why? Because.")).toEqual([
      { id: 1, text: "Revenue grew." },
      { id: 2, text: "Costs fell!" },
      { id: 3, text: "Why?" },
      { id: 4, text: "Because." },
    ]);
  });

  it("doesn't split on decimals, money, abbreviations or initials", () => {
    const s = splitSentences(
      "Revenue reached $1.3M in Q4 vs. $0.9M in Q3. Dr. Smith, e.g. the lead, met J. Doe in the U.S. office. Growth was 3.5x.",
    );
    expect(s.map((x) => x.text)).toEqual([
      "Revenue reached $1.3M in Q4 vs. $0.9M in Q3.",
      "Dr. Smith, e.g. the lead, met J. Doe in the U.S. office.",
      "Growth was 3.5x.",
    ]);
  });

  it("joins soft-wrapped PDF lines but keeps paragraphs and list items apart", () => {
    const text = "Kestrel helps utilities schedule\nfield technicians.\n\nKey results:\n- 52% less idle time\n- 140 customers";
    expect(splitSentences(text).map((x) => x.text)).toEqual([
      "Kestrel helps utilities schedule field technicians.",
      "Key results:",
      "- 52% less idle time",
      "- 140 customers",
    ]);
  });

  it("keeps a sentence that starts lowercase after a period attached", () => {
    expect(splitSentences("Approx. three quarters agreed. see appendix.").map((x) => x.text)).toEqual([
      "Approx. three quarters agreed. see appendix.",
    ]);
  });

  it("is stable: the same text always gives the same ids", () => {
    const t = "One. Two. Three.";
    expect(splitSentences(t)).toEqual(splitSentences(t));
  });

  it("formats as [id] lines for the prompt", () => {
    expect(formatNumbered(splitSentences("A b. C d."))).toBe("[1] A b.\n[2] C d.");
  });
});

describe("findNumbers", () => {
  it("parses values with separators, decimals and units", () => {
    expect(findNumbers("We hit 1,200 users, 52% retention, $3.6M ARR and 2.5x growth in 2026.")).toEqual([
      { raw: "1,200", value: 1200, qualified: false, display: "1,200" },
      { raw: "52", value: 52, qualified: true, display: "52%" },
      { raw: "3.6", value: 3.6, qualified: true, display: "$3.6M" },
      { raw: "2.5", value: 2.5, qualified: true, display: "2.5x" },
      { raw: "2026", value: 2026, qualified: false, display: "2026" },
    ]);
  });

  it("ignores digits inside words like Q4 or B2B", () => {
    expect(findNumbers("Q4 B2B")).toEqual([]);
  });

  it("treats small bare counts as structural, everything else as a fact", () => {
    const [three, fifty, pct] = findNumbers("3 steps, 50 sites, 5%");
    expect(needsSource(three)).toBe(false);
    expect(needsSource(fifty)).toBe(true);
    expect(needsSource(pct)).toBe(true);
  });
});

describe("ungroundedNumbers", () => {
  const cited = splitSentences("Customers cut idle time by 52% across 140 utilities. Revenue reached $1,300,000.");

  it("passes numbers that appear in cited sentences, however they're written", () => {
    expect(ungroundedNumbers("Idle time down 52% at 140 utilities", cited)).toEqual([]);
    expect(ungroundedNumbers("Revenue of $1300000", cited)).toEqual([]);
  });

  it("flags numbers the sources don't contain", () => {
    expect(ungroundedNumbers("Idle time down 55% at 140 utilities, saving $9M", cited)).toEqual(["55", "9"]);
  });

  it("doesn't flag small structural counts", () => {
    expect(ungroundedNumbers("Three changes, 3 steps, top 5 risks", cited)).toEqual([]);
  });
});

describe("chart-scale and slide-level grounding", () => {
  it("accepts the same value written at a different scale", async () => {
    const cited = splitSentences("Revenue reached $1,300,000 last year.");
    expect(ungroundedNumbers("1.3", cited)).toEqual([]);
    expect(ungroundedNumbers("1300", cited)).toEqual([]);
    expect(ungroundedNumbers("1.4", cited)).toEqual(["1.4"]);
  });

  it("slideFactText includes claims and chart values but not metadata", async () => {
    const { slideFactText } = await import("@/ai/grounding");
    const text = slideFactText({
      id: "s9",
      type: "chart_takeaway",
      title: "Revenue tripled",
      chart: { kind: "column", categories: ["2024", "2025"], series: [{ name: "ARR", values: [0.4, 1.3] }], unit: "$M", highlight: 1 },
      takeaway: "Self-serve drives 60% of growth",
      source: "Billing data, Q3 2026",
      sourceRefs: [12, 40],
      notes: "Mention the 2027 target",
    });
    for (const s of ["Revenue tripled", "2024", "0.4", "1.3", "60%"]) expect(text).toContain(s);
    for (const s of ["Q3 2026", "12", "40", "2027", "s9"]) expect(text).not.toContain(s);
  });
});
