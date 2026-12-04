import { describe, expect, it } from "vitest";
import { AA_LARGE, AA_NORMAL, contrastRatio, hexToRgb, isHex, pptxColor } from "@/slides/color";
import { LIMITS, StyleFamilySchema } from "@/slides/schema";
import {
  CANVAS,
  COLUMN_WIDTH,
  columns,
  CONTENT,
  GRID,
  MIN_FONT_SIZE,
  space,
  STYLE_FAMILIES,
  styleVars,
  TYPE,
  UNIT,
} from "@/slides/tokens";

describe("colour helpers", () => {
  it("parses and converts hex", () => {
    expect(isHex("#0B3D91")).toBe(true);
    expect(isHex("#FFF")).toBe(false);
    expect(hexToRgb("#0B3D91")).toEqual([11, 61, 145]);
    expect(pptxColor("#0b3d91")).toBe("0B3D91");
    expect(() => hexToRgb("#xyz123")).toThrow();
  });

  it("computes WCAG contrast", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrastRatio("#FFFFFF", "#000000")).toBeCloseTo(21, 5);
    expect(contrastRatio("#777777", "#777777")).toBe(1);
    // Known value: #767676 on white is the classic 4.54:1.
    expect(contrastRatio("#767676", "#FFFFFF")).toBeCloseTo(4.54, 2);
  });
});

describe("canvas and grid", () => {
  it("is 1920×1080 with a 12-column grid, 120px margins and 32px gutters", () => {
    expect(CANVAS).toEqual({ width: 1920, height: 1080 });
    expect(GRID).toMatchObject({ columns: 12, marginX: 120, gutter: 32 });
    expect(CONTENT.width).toBe(1680);
  });

  it("columns() spans the content area exactly", () => {
    expect(columns(1, 12)).toEqual({ x: 120, width: 1680 });
    const left = columns(1, 6);
    const right = columns(7, 6);
    expect(left.x + left.width + GRID.gutter).toBeCloseTo(right.x, 9);
    expect(right.x + right.width).toBeCloseTo(1800, 9);
    expect(columns(4, 1).width).toBeCloseTo(COLUMN_WIDTH, 9);
  });

  it("columns() rejects spans outside the grid", () => {
    expect(() => columns(0, 3)).toThrow();
    expect(() => columns(10, 4)).toThrow();
    expect(() => columns(1, 0)).toThrow();
    expect(() => columns(1.5, 2)).toThrow();
  });

  it("all fixed spacing is a multiple of 8", () => {
    expect(UNIT).toBe(8);
    expect(space(3)).toBe(24);
    for (const v of [GRID.marginX, GRID.marginY, GRID.gutter]) expect(v % UNIT).toBe(0);
    for (const s of Object.values(STYLE_FAMILIES)) expect(s.radius % UNIT).toBe(0);
  });
});

describe("type scale", () => {
  it("matches the plan: 240 / 104 / 60 / 36 / 28 / 22 / 20", () => {
    expect(Object.values(TYPE).map((t) => t.size)).toEqual([240, 104, 60, 36, 28, 22, 20]);
  });

  it("never goes below the minimum size", () => {
    expect(MIN_FONT_SIZE).toBe(20);
    for (const t of Object.values(TYPE)) expect(t.size).toBeGreaterThanOrEqual(MIN_FONT_SIZE);
  });
});

describe("style families", () => {
  const families = Object.entries(STYLE_FAMILIES);

  it("defines tokens for every family in the schema", () => {
    expect(Object.keys(STYLE_FAMILIES).sort()).toEqual([...StyleFamilySchema.options].sort());
  });

  it.each(families)("%s: every colour role is a 6-digit hex", (_name, s) => {
    expect(Object.keys(s.colors).sort()).toEqual(
      ["accent", "background", "muted", "primary", "rule", "surface", "text"],
    );
    for (const hex of [...Object.values(s.colors), ...s.chart]) expect(isHex(hex)).toBe(true);
  });

  it.each(families)("%s: uses at most 2 fonts, each with a PowerPoint fallback", (_name, s) => {
    const names = new Set([s.fonts.heading.family, s.fonts.body.family]);
    expect(names.size).toBeLessThanOrEqual(2);
    for (const f of [s.fonts.heading, s.fonts.body]) {
      expect(f.fallback).toBeTruthy();
      expect(f.css).toContain(f.fallback);
    }
  });

  it.each(families)("%s: text colours pass WCAG AA on background and surface", (_name, s) => {
    const { background, surface, text, muted, primary, accent } = s.colors;
    for (const bg of [background, surface]) {
      // Body and caption text can be small: needs 4.5.
      expect(contrastRatio(text, bg)).toBeGreaterThanOrEqual(AA_NORMAL);
      expect(contrastRatio(muted, bg)).toBeGreaterThanOrEqual(AA_NORMAL);
      expect(contrastRatio(primary, bg)).toBeGreaterThanOrEqual(AA_NORMAL);
      expect(contrastRatio(accent, bg)).toBeGreaterThanOrEqual(AA_NORMAL);
    }
    // Text placed on a primary-coloured block uses the background colour.
    expect(contrastRatio(background, primary)).toBeGreaterThanOrEqual(AA_NORMAL);
  });

  it.each(families)("%s: chart colours are visible on the background (≥ 3:1)", (_name, s) => {
    // Enough colours for the largest pie and for every series.
    expect(s.chart.length).toBeGreaterThanOrEqual(Math.max(LIMITS.pieMaxSlices, LIMITS.chartMaxSeries));
    expect(new Set(s.chart).size).toBe(s.chart.length);
    for (const hex of s.chart) expect(contrastRatio(hex, s.colors.background)).toBeGreaterThanOrEqual(AA_LARGE);
  });

  it("dark flag matches the background", () => {
    for (const s of Object.values(STYLE_FAMILIES)) {
      expect(s.dark).toBe(contrastRatio(s.colors.background, "#000000") < contrastRatio(s.colors.background, "#FFFFFF"));
    }
  });

  it("the two families look different", () => {
    const [a, b] = Object.values(STYLE_FAMILIES);
    expect(a.colors.background).not.toBe(b.colors.background);
    expect(a.fonts.heading.family).not.toBe(b.fonts.heading.family);
  });
});

describe("styleVars", () => {
  it("exposes every colour role and both fonts as CSS variables", () => {
    const vars = styleVars("consulting");
    expect(vars["--slide-color-primary"]).toBe("#0B3D91");
    expect(vars["--slide-font-heading"]).toContain("Inter");
    expect(Object.keys(vars).filter((k) => k.startsWith("--slide-color-"))).toHaveLength(7);
  });
});
