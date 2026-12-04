import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SAMPLE_SLIDES } from "@/slides/fixtures";
import { BIG_STAT_SIDE_BY_SIDE_MAX_CHARS } from "@/slides/layouts/BigStatLayout";
import { LAYOUTS } from "@/slides/layouts";
import { PlaceholderLayout } from "@/slides/layouts/Placeholder";
import { type Slide, type SlideOfType, SlideSchema } from "@/slides/schema";
import { SlideView } from "@/slides/SlideView";

/** Strings a viewer should see on the slide (everything except ids, refs and notes). */
function visibleText(value: unknown, key = ""): string[] {
  if (["id", "type", "sourceRefs", "notes", "kind", "highlight"].includes(key)) return [];
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap((v) => visibleText(v));
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([k, v]) => visibleText(v, k));
  }
  return [];
}

function textOf(slide: Slide, family: "consulting" | "editorial_dark" = "consulting"): string {
  const html = renderToStaticMarkup(<SlideView slide={slide} family={family} />);
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
}

const built = SAMPLE_SLIDES.filter((s) => LAYOUTS[s.type] !== PlaceholderLayout);

describe("built layouts", () => {
  it("covers the first five Phase 1 layouts", () => {
    expect(built.map((s) => s.type).sort()).toEqual(
      ["big_stat", "section_divider", "statement", "three_points", "title"],
    );
  });

  it.each(built.map((s) => [s.type, s] as const))("%s shows every visible field", (_t, slide) => {
    // Fill optional fields so nothing is skipped by accident.
    const full = SlideSchema.parse({
      source: "Customer data, Q3 2026",
      ...slide,
      ...(slide.type === "statement" ? { support: "Measured across 140 companies" } : {}),
      ...(slide.type === "section_divider" ? { kicker: "Part 1" } : {}),
    });
    const text = textOf(full);
    for (const s of visibleText(full)) expect(text).toContain(s);
  });

  it("does not render optional fields that are missing", () => {
    const bare = SlideSchema.parse({ id: "t", type: "title", title: "Just a title" });
    const text = textOf(bare);
    expect(text).not.toContain("·");
    expect(text).not.toContain("Source:");
  });

  it("numbers three_points 01–03", () => {
    const slide = SAMPLE_SLIDES.find((s) => s.type === "three_points")!;
    const text = textOf(slide);
    expect(text).toMatch(/01 .* 02 .* 03 /);
  });
});

describe("big_stat arrangement", () => {
  const base = SAMPLE_SLIDES.find((s): s is SlideOfType<"big_stat"> => s.type === "big_stat")!;
  const render = (value: string) =>
    renderToStaticMarkup(<SlideView slide={{ ...base, stat: { ...base.stat, value } }} family="consulting" />);

  it(`short values (≤ ${BIG_STAT_SIDE_BY_SIDE_MAX_CHARS} chars) sit beside the points`, () => {
    expect(render("52%")).toContain("flex-direction:row");
  });

  it("long values take the full width with points below", () => {
    const html = render("$12.5M/y");
    expect(html).not.toContain("flex-direction:row;align-items:flex-end");
    expect(html).toContain("white-space:nowrap");
  });
});
