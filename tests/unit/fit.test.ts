import { describe, expect, it, vi } from "vitest";
import type { AiDeps } from "@/ai/client";
import { fitDeck, fitSlide, setAtPath, shortenSchemaFor } from "@/ai/fit";
import { fieldsFor, findOverflows, pathKey } from "@/slides/fit";
import { SAMPLE_SLIDES } from "@/slides/fixtures";
import { styleFor, textWidth, wrap } from "@/slides/measure";
import { SAMPLE_DECKS } from "@/slides/samples";
import { SlideSchema, StyleFamilySchema, type Slide } from "@/slides/schema";

describe("measurement matches the browser", () => {
  // Widths measured in Chromium on /demo with the real fonts (Dec 2026).
  it.each([
    ["Customers cut technician idle time by 52% in their first quarter", "title", "consulting", 1777.9],
    ["Customers cut technician idle time by 52% in their first quarter", "title", "editorial_dark", 1679.5],
    ["Technicians spend half their day waiting, not working", "display", "consulting", 2564.8],
    ["Measured across 140 utility companies over 90 days", "body", "consulting", 695.6],
    ["Kestrel founding team · Dec 2026", "label", "consulting", 458.0],
    ["$12.5M/y", "stat", "editorial_dark", 930.3],
  ] as const)("%s (%s, %s)", (text, role, family, browser) => {
    expect(Math.abs(textWidth(text, styleFor(role, family)) - browser)).toBeLessThan(1);
  });

  it("wraps at spaces but never inside non-breaking hyphens", () => {
    const style = styleFor("title", "consulting");
    const lines = wrap("Most revenue now comes from self‑serve sign‑ups", style, 1376).lines;
    expect(lines.some((l) => l.endsWith("sign") || l.endsWith("self"))).toBe(false);
  });
});

describe("capacity model", () => {
  it("finds no overflow on any sample or gallery slide (they render cleanly)", { timeout: 60_000 }, () => {
    for (const { deck } of SAMPLE_DECKS) for (const s of deck.slides) expect(findOverflows(s, deck.styleFamily), s.id).toEqual([]);
    for (const f of StyleFamilySchema.options) for (const s of SAMPLE_SLIDES) expect(findOverflows(s, f), `${f} ${s.id}`).toEqual([]);
  });

  it("flags a title that needs three lines, with a character budget", () => {
    const slide = SlideSchema.parse({
      id: "x",
      type: "big_stat",
      title: "Customers everywhere dramatically reduced technician idle waiting time by fifty two percent quickly",
      stat: { value: "52%", label: "less idle time" },
    });
    const [o] = findOverflows(slide, "consulting");
    expect(pathKey(o.path)).toBe("title");
    expect(o.lines).toBe(3);
    expect(o.maxChars).toBeGreaterThan(60);
    expect(o.maxChars).toBeLessThan(100);
  });

  it("uses the layout variant's widths (rows give bodies more room than columns)", () => {
    const body = "Set daily headcount from the order forecast instead of fixed rotas";
    const base = { id: "x", type: "three_points", title: "Three changes", points: [1, 2, 3].map(() => ({ heading: "Plan shifts", body })) };
    const cols = fieldsFor(SlideSchema.parse({ ...base, variant: "columns" }), "consulting").find((f) => pathKey(f.path) === "points.0.body")!;
    const rows = fieldsFor(SlideSchema.parse({ ...base, variant: "rows" }), "consulting").find((f) => pathKey(f.path) === "points.0.body")!;
    expect(rows.width).toBeGreaterThan(cols.width);
  });

  it("marks combined fields (presenter · date) as not editable", () => {
    const s = SlideSchema.parse({ id: "x", type: "title", title: "T", presenter: "Team", date: "Dec 2026" });
    expect(fieldsFor(s, "consulting").find((f) => pathKey(f.path) === "presenter")?.editable).toBe(false);
  });
});

const tooLongTitle = "Customers everywhere dramatically reduced technician idle waiting time by 52% very quickly indeed";
const statSlide = () =>
  SlideSchema.parse({ id: "s2", type: "big_stat", title: tooLongTitle, stat: { value: "52%", label: "less idle time" }, source: "Pilot data" });

describe("shortenSchemaFor", () => {
  const overflows = findOverflows(statSlide(), "consulting");
  const schema = shortenSchemaFor(overflows);
  const issues = (v: unknown) => {
    const r = schema.safeParse(v);
    return r.success ? [] : r.error.issues.map((i) => i.message);
  };

  it("accepts a shorter text with the same numbers", () => {
    expect(issues({ fields: [{ path: "title", text: "Customers cut idle time by 52%" }] })).toEqual([]);
  });

  it("rejects new numbers, text over the limit, and missing fields", () => {
    expect(issues({ fields: [{ path: "title", text: "Customers cut idle time by 55%" }] })[0]).toContain("adds numbers not in the original: 55");
    expect(issues({ fields: [{ path: "title", text: "x".repeat(200) }] })[0]).toMatch(/characters; limit/);
    expect(issues({ fields: [] })).toContain("Missing field title");
  });
});

describe("setAtPath", () => {
  it("strips display-only formatting before storing", () => {
    const s = statSlide();
    expect(setAtPath(s, ["source"], "Source: Pilot")).toMatchObject({ source: "Pilot" });
    expect(setAtPath(s, ["title"], "Source: self‑serve wins").title).toBe("Source: self-serve wins");
    expect(s.title).toBe(tooLongTitle); // original untouched
  });
});

function fakeDeps(answers: unknown[]) {
  let i = 0;
  const create = vi.fn(async (params: { model: string }) => ({
    model: params.model,
    stop_reason: "end_turn",
    stop_details: null,
    content: [{ type: "text", text: JSON.stringify(answers[Math.min(i++, answers.length - 1)]) }],
    usage: { input_tokens: 300, output_tokens: 40, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
  }));
  return { deps: { anthropic: { beta: { messages: { create } } }, logUsage: async () => {} } as unknown as AiDeps, create };
}

describe("fitSlide", () => {
  it("leaves slides that fit alone and makes no AI call", async () => {
    const { deps, create } = fakeDeps([]);
    const out = await fitSlide("u", SAMPLE_SLIDES[3], "consulting", deps);
    expect(out.status).toBe("fits");
    expect(create).not.toHaveBeenCalled();
  });

  it("shortens an overflowing field with the cheap model", async () => {
    const { deps, create } = fakeDeps([{ fields: [{ path: "title", text: "Customers cut idle time by 52% in one quarter" }] }]);
    const out = await fitSlide("u", statSlide(), "consulting", deps);
    expect(out.status).toBe("shortened");
    expect(out.slide).toMatchObject({ title: "Customers cut idle time by 52% in one quarter" });
    expect(create.mock.calls[0][0]).toMatchObject({ model: "claude-haiku-5-5" });
  });

  it("switches to a roomier variant when shortening doesn't work", async () => {
    // 12 long words: within the word limit, too many characters for a column, fine as a row.
    const body = "Reconfigure departmental scheduling responsibilities, prioritising forecast-informed headcount allocations, eliminating inflexible weekly rotations";
    const slide = SlideSchema.parse({
      id: "s5",
      type: "three_points",
      variant: "columns",
      title: "Three changes deliver the saving",
      points: [1, 2, 3].map((n) => ({ heading: `Change ${n}`, body })),
    });
    // The model keeps returning the same too-long text.
    const same = { fields: [0, 1, 2].map((n) => ({ path: `points.${n}.body`, text: body })) };
    const { deps } = fakeDeps([same]);
    // Columns can't hold it; rows can.
    const forced = { ...slide, variant: "columns" } as Slide;
    const out = await fitSlide("u", forced, "consulting", deps);
    expect(out.status).toBe("roomier");
    expect(out.slide).toMatchObject({ variant: "rows" });
    expect(findOverflows(out.slide, "consulting")).toEqual([]);
  });

  it("reports what still overflows instead of shrinking text", async () => {
    const long = Array(20).fill("verylongwordhere").join(" ");
    const slide = SlideSchema.parse({ id: "s9", type: "chart_takeaway", title: "Revenue grew", chart: { kind: "column", categories: ["A", "B"], series: [{ name: "x", values: [1, 2] }] }, takeaway: long.split(" ").slice(0, 20).join(" ") });
    const { deps } = fakeDeps([{ fields: [{ path: "takeaway", text: "x".repeat(500) }] }]);
    const out = await fitSlide("u", slide, "consulting", deps);
    expect(out.status).toBe("overflow");
    expect(out.overflows.map((o) => pathKey(o.path))).toContain("takeaway");
  });
});

describe("fitDeck", () => {
  it("returns a valid deck and per-slide statuses", async () => {
    const { deps } = fakeDeps([{ fields: [{ path: "title", text: "Customers cut idle time by 52% in one quarter" }] }]);
    const deck = { title: "T", styleFamily: "consulting" as const, slides: [SAMPLE_SLIDES[0], statSlide()] };
    const out = await fitDeck("u", deck, deps);
    expect(out.statuses).toEqual(["fits", "shortened"]);
    expect(out.overflowing).toEqual([]);
    expect(out.promptVersion).toBe("fit-v1");
  });
});
