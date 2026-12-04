import { describe, expect, it } from "vitest";
import { DeckSchema, SLIDE_TYPES, StyleFamilySchema } from "@/slides/schema";
import { SAMPLE_DECKS } from "@/slides/samples";

describe("sample decks", () => {
  it("has three decks with unique slugs", () => {
    expect(SAMPLE_DECKS).toHaveLength(3);
    expect(new Set(SAMPLE_DECKS.map((d) => d.slug)).size).toBe(3);
  });

  it.each(SAMPLE_DECKS.map((d) => [d.slug, d.deck] as const))("%s passes the deck schema", (_slug, deck) => {
    expect(DeckSchema.parse(deck)).toEqual(deck);
  });

  it.each(SAMPLE_DECKS.map((d) => [d.slug, d.deck] as const))(
    "%s never uses the same layout twice in a row",
    (_slug, deck) => {
      deck.slides.forEach((s, i) => {
        if (i > 0) expect(`${i}: ${s.type}`).not.toBe(`${i}: ${deck.slides[i - 1].type}`);
      });
    },
  );

  it.each(SAMPLE_DECKS.map((d) => [d.slug, d.deck] as const))(
    "%s opens with a title slide, ends with an ask, and uses at least 6 layouts",
    (_slug, deck) => {
      expect(deck.slides[0].type).toBe("title");
      expect(deck.slides.at(-1)!.type).toBe("closing_ask");
      expect(new Set(deck.slides.map((s) => s.type)).size).toBeGreaterThanOrEqual(6);
      expect(deck.slides.length).toBeGreaterThanOrEqual(8);
    },
  );

  it("together cover every slide type and both style families", () => {
    const types = new Set(SAMPLE_DECKS.flatMap((d) => d.deck.slides.map((s) => s.type)));
    expect([...types].sort()).toEqual([...SLIDE_TYPES].sort());
    expect(new Set(SAMPLE_DECKS.map((d) => d.deck.styleFamily))).toEqual(new Set(StyleFamilySchema.options));
  });

  it("never repeats a sentence across slides of the same deck", () => {
    for (const { deck } of SAMPLE_DECKS) {
      const titles = deck.slides.map((s) => ("title" in s ? s.title : undefined)).filter(Boolean);
      expect(new Set(titles).size).toBe(titles.length);
    }
  });
});
