import { describe, expect, it } from "vitest";
import { donutPath, formatValue, niceScale, niceStep, normalise, pieSlices } from "@/slides/chartMath";

describe("niceStep", () => {
  it("rounds up to 1, 2, 2.5, 5 or 10 × 10^k", () => {
    expect(niceStep(0.9)).toBe(1);
    expect(niceStep(1.3)).toBe(2);
    expect(niceStep(2.2)).toBe(2.5);
    expect(niceStep(3)).toBe(5);
    expect(niceStep(7)).toBe(10);
    expect(niceStep(230)).toBe(250);
    expect(niceStep(0.04)).toBeCloseTo(0.05, 10);
  });

  it("falls back to 1 for nonsense", () => {
    expect(niceStep(0)).toBe(1);
    expect(niceStep(-5)).toBe(1);
    expect(niceStep(NaN)).toBe(1);
  });
});

describe("niceScale", () => {
  it("starts at zero for positive data and ends on a round number", () => {
    expect(niceScale([1.2, 1.9, 3.6])).toEqual({ min: 0, max: 4, step: 1, ticks: [0, 1, 2, 3, 4] });
  });

  it("includes negative values", () => {
    const s = niceScale([-30, 10, 45]);
    expect(s.min).toBeLessThanOrEqual(-30);
    expect(s.max).toBeGreaterThanOrEqual(45);
    expect(s.ticks).toContain(0);
  });

  it("handles all-zero data", () => {
    expect(niceScale([0, 0]).max).toBeGreaterThan(0);
  });

  it("produces clean decimal ticks", () => {
    for (const t of niceScale([0.1, 0.7]).ticks) expect(String(t)).not.toMatch(/0000|9999/);
  });

  it("normalise maps the range to 0–1", () => {
    const s = niceScale([0, 100]);
    expect(normalise(0, s)).toBe(0);
    expect(normalise(s.max, s)).toBe(1);
  });
});

describe("formatValue", () => {
  it.each([
    [3.6, "$M", "$3.6M"],
    [2400, "$", "$2,400"],
    [52, "%", "52%"],
    [1200, "users", "1,200 users"],
    [3.14159, undefined, "3.1"],
    [-4.5, "%", "−4.5%"],
    [-2, "€k", "−€2k"],
    [3, "x", "3x"],
  ])("%s with %s → %s", (v, unit, out) => {
    expect(formatValue(v, unit)).toBe(out);
  });
});

describe("pie", () => {
  it("splits a full circle by share", () => {
    const slices = pieSlices([2, 1, 1]);
    expect(slices.map((s) => s.share)).toEqual([0.5, 0.25, 0.25]);
    expect(slices[0].startAngle).toBe(0);
    expect(slices.at(-1)!.endAngle).toBeCloseTo(2 * Math.PI, 10);
  });

  it("handles a zero total without NaN", () => {
    expect(pieSlices([0, 0]).every((s) => s.share === 0)).toBe(true);
  });

  it("draws a full ring for a single 100% slice", () => {
    const d = donutPath(100, 100, 100, 60, 0, 2 * Math.PI);
    expect(d.match(/Z/g)).toHaveLength(2);
    expect(d).not.toContain("NaN");
  });
});
