import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { arrangeDeck, defaultVariant, fittingVariants, layoutKey, resolveVariant } from "@/slides/layoutSelect";
import { SAMPLE_DECKS } from "@/slides/samples";
import { SlideSchema, type Slide } from "@/slides/schema";
import { SlideView } from "@/slides/SlideView";

const slide = (s: Record<string, unknown>) => SlideSchema.parse({ id: "x", ...s });

const stat = (value: string, points?: string[]) =>
  slide({ type: "big_stat", title: "A point about one number", stat: { value, label: "measure" }, points });
const quote = (words: number) =>
  slide({ type: "quote", quote: Array(words).fill("word").join(" "), attribution: { name: "Ops lead" } });
const three = (body: string) =>
  slide({
    type: "three_points",
    title: "Three parallel ideas",
    points: [1, 2, 3].map((n) => ({ heading: `Idea ${n}`, body })),
  });
const statement = (title: string, variant?: "plain" | "emphasis") => slide({ type: "statement", title, variant });

describe("variant by content amount", () => {
  it("big_stat: side only for short values with points", () => {
    expect(defaultVariant(stat("52%", ["context"]))).toBe("side");
    expect(defaultVariant(stat("$12.5M/y", ["context"]))).toBe("stacked");
    expect(defaultVariant(stat("52%"))).toBe("stacked");
  });

  it("quote: large up to 18 words", () => {
    expect(defaultVariant(quote(18))).toBe("large");
    expect(defaultVariant(quote(19))).toBe("standard");
  });

  it("three_points: rows when a body is too long for a column", () => {
    expect(defaultVariant(three("Short body of a few words"))).toBe("columns");
    expect(defaultVariant(three("This body has far too many words to sit in a narrow column"))).toBe("rows");
  });

  it("layouts without variants return none", () => {
    expect(defaultVariant(slide({ type: "timeline", title: "Plan", steps: [1, 2, 3].map((n) => ({ label: `Q${n}`, heading: "Step" })) }))).toBeUndefined();
  });
});

describe("resolveVariant", () => {
  it("keeps a stored choice that fits", () => {
    expect(resolveVariant(statement("Point", "emphasis"))).toBe("emphasis");
    expect(resolveVariant({ ...stat("52%", ["x"]), variant: "stacked" } as Slide)).toBe("stacked");
  });

  it("ignores a stored choice the content no longer fits (e.g. text got longer)", () => {
    expect(resolveVariant({ ...stat("$12.5M/y", ["x"]), variant: "side" } as Slide)).toBe("stacked");
    expect(fittingVariants(quote(30))).toEqual(["standard"]);
  });
});

describe("arrangeDeck", () => {
  it("alternates variants so the same layout never appears twice in a row", () => {
    const { slides, repeats } = arrangeDeck([statement("One"), statement("Two"), statement("Three")]);
    expect(slides.map(layoutKey)).toEqual(["statement:plain", "statement:emphasis", "statement:plain"]);
    expect(repeats).toEqual([]);
  });

  it("reports repeats it can't avoid", () => {
    const long = stat("$12.5M/y", ["x"]); // only "stacked" fits
    const { repeats } = arrangeDeck([long, { ...long, id: "y" }]);
    expect(repeats).toEqual([1]);
  });

  it("keeps variants someone chose on purpose", () => {
    const { slides } = arrangeDeck([statement("One", "emphasis"), statement("Two", "emphasis")]);
    expect(slides.map((s) => resolveVariant(s))).toEqual(["emphasis", "emphasis"]);
  });

  it("stores the chosen variant so every renderer agrees", () => {
    const { slides } = arrangeDeck([stat("52%", ["x"])]);
    expect(slides[0]).toMatchObject({ variant: "side" });
    expect(SlideSchema.parse(slides[0])).toEqual(slides[0]);
  });

  it("leaves the sample decks without repeats", () => {
    for (const { deck } of SAMPLE_DECKS) expect(arrangeDeck(deck.slides).repeats).toEqual([]);
  });
});

describe("layouts follow the variant", () => {
  const html = (s: Slide) => renderToStaticMarkup(createElement(SlideView, { slide: s, family: "consulting" }));

  it("three_points rows render one row per point", () => {
    const rows = html({ ...three("Short body"), variant: "rows" } as Slide);
    const cols = html(three("Short body"));
    expect(rows).toContain("flex-direction:column");
    expect(rows).not.toEqual(cols);
  });

  it("emphasis statement sets a surface background and primary text", () => {
    const out = html(statement("Point", "emphasis"));
    expect(out).toContain("background:var(--slide-color-surface)");
    expect(out).toContain("color:var(--slide-color-primary)");
  });
});
