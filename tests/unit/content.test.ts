import { describe, expect, it, vi } from "vitest";
import type { AiDeps } from "@/ai/client";
import { fallbackSlide, mapLimit, sentencesForSlide, writerSchemaFor, writeSlides, WRITE_CONCURRENCY } from "@/ai/content";
import type { Outline, OutlineSlide } from "@/ai/outline";
import { contentUserPrompt } from "@/ai/prompts/content";
import { splitSentences } from "@/ai/sentences";
import { DeckSchema } from "@/slides/schema";

const SOURCE = [
  "Kestrel helps utilities schedule field technicians.", // 1
  "Technicians spend half their day waiting.", // 2
  "Customers cut idle time by 52% in their first quarter.", // 3
  "The pilot covered 140 utility companies over 90 days.", // 4
  "Annual recurring revenue grew from $0.4M in Q1 to $1.3M in Q4.", // 5
  "We are raising $2M to reach fifty customers.", // 6
].join(" ");
const sentences = splitSentences(SOURCE);

const outline: Outline = {
  deckTitle: "Kestrel seed pitch",
  slides: [
    { type: "title", title: "Field service without the idle time", keyPoint: "Promise.", sourceRefs: [] },
    { type: "big_stat", title: "Customers cut idle time by 52% in one quarter", keyPoint: "Proof.", sourceRefs: [3] },
    { type: "chart_takeaway", title: "Recurring revenue tripled within the year", keyPoint: "ARR trend.", sourceRefs: [5] },
    { type: "closing_ask", title: "We're raising $2M to reach fifty customers", keyPoint: "Ask.", sourceRefs: [6] },
  ],
};
const brief = { audience: "Seed investors", goal: "Raise $2M", styleFamily: "editorial_dark" as const };

// What a well-behaved writer returns for each planned slide, by title.
const GOOD: Record<string, unknown> = {
  [outline.slides[0].title]: { subtitle: "Seed round", sourceRefs: [] },
  [outline.slides[1].title]: {
    stat: { value: "52%", label: "less idle time per technician" },
    points: ["Across 140 utilities over 90 days"],
    sourceRefs: [3, 4],
  },
  [outline.slides[2].title]: {
    chart: { kind: "column", categories: ["Q1", "Q4"], series: [{ name: "ARR", values: [0.4, 1.3] }], unit: "$M", highlight: 1 },
    takeaway: "Growth came after the self-serve launch",
    sourceRefs: [5],
  },
  [outline.slides[3].title]: { points: ["Reach fifty customers"], sourceRefs: [6] },
};

function fakeDeps(answer: (title: string, attempt: number) => unknown) {
  const calls: { title: string; model: string; prompt: string }[] = [];
  const attempts = new Map<string, number>();
  let inFlight = 0;
  let maxInFlight = 0;
  const create = vi.fn(async (params: { model: string; messages: { content: string }[] }) => {
    inFlight++;
    maxInFlight = Math.max(maxInFlight, inFlight);
    await new Promise((r) => setTimeout(r, 5));
    const prompt = params.messages[0].content;
    const title = prompt.match(/Title \(fixed, don't rewrite\): (.*)/)![1];
    const attempt = (attempts.get(title) ?? 0) + 1;
    attempts.set(title, attempt);
    calls.push({ title, model: params.model, prompt });
    inFlight--;
    return {
      model: params.model,
      stop_reason: "end_turn",
      stop_details: null,
      content: [{ type: "text", text: JSON.stringify(answer(title, attempt)) }],
      usage: { input_tokens: 800, output_tokens: 150, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
    };
  });
  const deps = {
    anthropic: { beta: { messages: { create } } },
    logUsage: async () => {},
  } as unknown as AiDeps;
  return { deps, calls, maxInFlight: () => maxInFlight };
}

describe("sentencesForSlide", () => {
  it("gives the writer the cited sentences plus one either side", () => {
    expect(sentencesForSlide(outline.slides[1], sentences).map((s) => s.id)).toEqual([2, 3, 4]);
    expect(sentencesForSlide(outline.slides[0], sentences)).toEqual([]);
    expect(sentencesForSlide({ ...outline.slides[1], sourceRefs: [6] }, sentences).map((s) => s.id)).toEqual([5, 6]);
  });
});

describe("writerSchemaFor", () => {
  const plan = outline.slides[1];
  const schema = writerSchemaFor(plan, sentencesForSlide(plan, sentences));
  const issues = (v: unknown) => {
    const r = schema.safeParse(v);
    return r.success ? [] : r.error.issues.map((i) => i.message);
  };

  it("accepts grounded content for the planned layout", () => {
    expect(issues(GOOD[plan.title])).toEqual([]);
  });

  it("rejects numbers not in the cited sentences, including chart values", () => {
    expect(issues({ ...(GOOD[plan.title] as object), stat: { value: "60%", label: "less idle time" } })).toContain(
      "Numbers 60 aren't in the cited sentences; cite where they come from or remove them",
    );
    const chartPlan = outline.slides[2];
    const chartSchema = writerSchemaFor(chartPlan, sentencesForSlide(chartPlan, sentences));
    const bad = { ...(GOOD[chartPlan.title] as { chart: object }), chart: { kind: "column", categories: ["Q1", "Q4"], series: [{ name: "ARR", values: [0.4, 1.9] }] } };
    expect(chartSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects citing sentences the writer wasn't shown", () => {
    expect(issues({ ...(GOOD[plan.title] as object), sourceRefs: [6] })).toContain("Cite only the sentence ids you were given");
  });

  it("still enforces the layout's own limits", () => {
    expect(issues({ ...(GOOD[plan.title] as object), stat: { value: "52 percent", label: "x" } }).length).toBeGreaterThan(0);
  });
});

describe("writeSlides", () => {
  it("writes every slide with the cheap model, keeps planned titles and layouts", async () => {
    const { deps, calls, maxInFlight } = fakeDeps((title) => GOOD[title]);
    const out = await writeSlides("user_a", brief, outline, sentences, deps);

    expect(DeckSchema.parse(out.deck)).toEqual(out.deck);
    expect(out.deck.slides.map((s) => [s.id, s.type, "title" in s ? s.title : ""])).toEqual(
      outline.slides.map((p, i) => [`s${i + 1}`, p.type, p.title]),
    );
    expect(out.fallbacks).toEqual([]);
    expect(calls.every((c) => c.model === "claude-haiku-5-5")).toBe(true);
    expect(maxInFlight()).toBeLessThanOrEqual(WRITE_CONCURRENCY);
    // Planner and writer citations are merged.
    expect(out.deck.slides[1].sourceRefs).toEqual([3, 4]);
    expect(out.promptVersion).toBe("content-v1");
  });

  it("retries a slide with an invented number and uses the fix", async () => {
    const { deps, calls } = fakeDeps((title, attempt) =>
      title === outline.slides[1].title && attempt === 1
        ? { stat: { value: "61%", label: "less idle time" }, sourceRefs: [3] }
        : GOOD[title],
    );
    const out = await writeSlides("user_a", brief, outline, sentences, deps);
    expect(out.fallbacks).toEqual([]);
    expect(calls.filter((c) => c.title === outline.slides[1].title)).toHaveLength(2);
    expect(out.deck.slides[1]).toMatchObject({ stat: { value: "52%" } });
  });

  it("falls back to a plain slide that keeps the point when the writer keeps failing", async () => {
    const { deps } = fakeDeps((title) =>
      title === outline.slides[2].title ? { takeaway: "Revenue grew 900%", sourceRefs: [5] } : GOOD[title],
    );
    const out = await writeSlides("user_a", brief, outline, sentences, deps);
    expect(out.fallbacks).toEqual([2]);
    expect(out.deck.slides[2]).toMatchObject({ id: "s3", type: "statement", title: outline.slides[2].title, sourceRefs: [5] });
  });

  it("fails the whole deck on infrastructure errors (not a content problem)", async () => {
    const deps = {
      anthropic: { beta: { messages: { create: vi.fn(async () => Promise.reject(new Error("ECONNRESET"))) } } },
      logUsage: async () => {},
    } as unknown as AiDeps;
    await expect(writeSlides("user_a", brief, outline, sentences, deps)).rejects.toThrow("ECONNRESET");
  });
});

describe("fallbackSlide", () => {
  it("keeps title, divider and closing layouts; others become statements", () => {
    const plan = (type: OutlineSlide["type"]): OutlineSlide => ({ type, title: "A short point", keyPoint: "x", sourceRefs: [1] });
    expect(fallbackSlide("s1", plan("title")).type).toBe("title");
    expect(fallbackSlide("s2", plan("closing_ask")).type).toBe("closing_ask");
    expect(fallbackSlide("s3", plan("timeline"))).toMatchObject({ type: "statement", sourceRefs: [1] });
  });
});

describe("content prompt", () => {
  it("marks the current slide in the outline and fixes the title", () => {
    const p = contentUserPrompt(
      { deckTitle: "D", audience: "A", goal: "G", outlineTitles: ["One", "Two", "Three"], index: 1 },
      outline.slides[1],
      sentencesForSlide(outline.slides[1], sentences),
    );
    expect(p).toContain("→ 2. Two");
    expect(p).toContain("Title (fixed, don't rewrite): Customers cut idle time by 52% in one quarter");
    expect(p).toContain("[3] Customers cut idle time by 52%");
  });
});

describe("mapLimit", () => {
  it("keeps order and caps concurrency", async () => {
    let active = 0;
    let peak = 0;
    const out = await mapLimit([30, 10, 20, 5, 1], 2, async (ms, i) => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, ms));
      active--;
      return i;
    });
    expect(out).toEqual([0, 1, 2, 3, 4]);
    expect(peak).toBe(2);
  });
});

describe("structured output format", () => {
  it("every layout's writer schema converts to a JSON schema without id/type/title", async () => {
    const { betaZodOutputFormat } = await import("@anthropic-ai/sdk/helpers/beta/zod");
    const { SLIDE_TYPES } = await import("@/slides/schema");
    for (const type of SLIDE_TYPES) {
      const plan: OutlineSlide = { type, title: "A point", keyPoint: "x", sourceRefs: [3] };
      const fmt = betaZodOutputFormat(writerSchemaFor(plan, sentencesForSlide(plan, sentences)));
      const props = Object.keys((fmt.schema as { properties: object }).properties);
      expect(props, type).toContain("sourceRefs");
      expect(props, type).not.toContain("title");
      expect(props, type).not.toContain("id");
    }
  });
});
