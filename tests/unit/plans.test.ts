import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const { monthStart, nextMonthStart, planOf, PLANS } = await import("@/lib/plans");

describe("plans", () => {
  it("unknown or missing plans are free", () => {
    expect(planOf("pro")).toBe("pro");
    expect(planOf("enterprise")).toBe("free");
    expect(planOf(null)).toBe("free");
  });
  it("months are calendar months in UTC", () => {
    const d = new Date("2026-12-31T23:30:00-05:00"); // already Jan 1 in UTC
    expect(monthStart(d).toISOString()).toBe("2027-01-01T00:00:00.000Z");
    expect(nextMonthStart(new Date("2026-12-06T10:00:00Z")).toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });
  it("follows the pricing table: free is 3 decks, PDF only, watermarked, no brand kits", () => {
    expect(PLANS.free).toMatchObject({ decksPerMonth: 3, pptx: false, watermark: true, brandKits: 0 });
    expect(PLANS.pro).toMatchObject({ pptx: true, watermark: false, brandKits: 2 });
    expect(PLANS.business.brandKits).toBe(Infinity);
  });
});
