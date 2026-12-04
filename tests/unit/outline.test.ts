import { describe, expect, it, vi } from "vitest";
import type { AiDeps } from "@/ai/client";
import { BriefSchema, outlineSchemaFor, type Outline } from "@/ai/outline";
import { planOutline } from "@/ai/planOutline";
import { OUTLINE_SYSTEM, outlineUserPrompt } from "@/ai/prompts/outline";
import { splitSentences } from "@/ai/sentences";

const SOURCE = [
  "Kestrel helps utilities schedule field technicians.",
  "Technicians spend half their day waiting.",
  "Customers cut idle time by 52% in their first quarter.",
  "The pilot covered 140 utility companies over 90 days.",
  "Annual recurring revenue grew from $0.4M in Q1 to $1.3M in Q4.",
  "We are raising $2M to reach fifty customers.",
].join(" ");
const sentences = splitSentences(SOURCE);
const brief = { audience: "Seed investors", goal: "Raise a $2M seed round", slideCount: 5, styleFamily: "editorial_dark" as const };

const good: Outline = {
  deckTitle: "Kestrel seed pitch",
  slides: [
    { type: "title", title: "Field service without the idle time", keyPoint: "Open with the promise.", sourceRefs: [] },
    { type: "statement", title: "Technicians spend half their day waiting, not working", keyPoint: "The problem.", sourceRefs: [2] },
    { type: "big_stat", title: "Customers cut idle time by 52% in one quarter", keyPoint: "Proof across 140 utilities over 90 days.", sourceRefs: [3, 4] },
    { type: "chart_takeaway", title: "Recurring revenue tripled within the year", keyPoint: "ARR from $0.4M to $1.3M.", sourceRefs: [5] },
    { type: "closing_ask", title: "We're raising $2M to reach fifty customers", keyPoint: "The ask.", sourceRefs: [6] },
  ],
};

const schema = outlineSchemaFor(sentences, 5);
const errors = (o: unknown) => {
  const r = schema.safeParse(o);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};
const withSlide = (i: number, patch: Partial<Outline["slides"][number]>) => ({
  ...good,
  slides: good.slides.map((s, j) => (j === i ? { ...s, ...patch } : s)),
});

describe("BriefSchema", () => {
  it("accepts a normal brief and bounds slide count", () => {
    const b = { ...brief, sourceDocId: "11111111-1111-4111-8111-111111111111" };
    expect(BriefSchema.safeParse(b).success).toBe(true);
    expect(BriefSchema.safeParse({ ...b, slideCount: 4 }).success).toBe(false);
    expect(BriefSchema.safeParse({ ...b, slideCount: 21 }).success).toBe(false);
  });
});

describe("outline rules", () => {
  it("accepts a well-formed, grounded outline", () => {
    expect(errors(good)).toEqual([]);
  });

  it("requires title first and closing_ask last", () => {
    expect(errors(withSlide(0, { type: "statement" }))).toContain("The first slide must be a title slide");
    expect(errors(withSlide(4, { type: "big_stat" }))).toContain("The last slide must be closing_ask");
  });

  it("rejects the same layout twice in a row", () => {
    expect(errors(withSlide(3, { type: "big_stat" }))).toContain(
      "Same layout as the slide before (big_stat); pick a different one",
    );
  });

  it("rejects numbers that the cited sentences don't contain", () => {
    expect(errors(withSlide(2, { title: "Customers cut idle time by 60% in one quarter" }))).toContain(
      "Numbers 60 don't appear in the cited sentences; cite the sentences they come from or remove them",
    );
    // Right number, but cited the wrong sentence.
    expect(errors(withSlide(2, { sourceRefs: [1] }))).toHaveLength(1);
  });

  it("rejects sentence ids that don't exist", () => {
    expect(errors(withSlide(1, { sourceRefs: [99] })).length).toBeGreaterThan(0);
  });

  it("requires citations on fact slides, not on title or closing", () => {
    expect(errors(withSlide(1, { sourceRefs: [] }))).toContain("Cite at least one source sentence for this slide");
  });

  it("enforces title length per slide type and no duplicate titles", () => {
    expect(errors(withSlide(0, { title: "one two three four five six seven eight nine ten eleven" }))).toContain(
      "Title has 11 words; max 10 for a title slide",
    );
    expect(errors(withSlide(3, { title: good.slides[1].title }))).toContain("Repeats another slide's title");
  });

  it("allows ±1 slide from the requested count, never below 5", () => {
    const ok = (requested: number) => outlineSchemaFor(sentences, requested).safeParse(good).success;
    expect(ok(6)).toBe(true); // 5 slides for 6 requested: within 1
    expect(ok(7)).toBe(false); // 2 short
    const four = { ...good, slides: [good.slides[0], good.slides[1], good.slides[2], good.slides[4]] };
    expect(errors(four).length).toBeGreaterThan(0); // 4 is below the 5-slide minimum
  });
});

describe("planner prompt", () => {
  it("keeps the system prompt stable (cacheable) and puts the brief and numbered source in the user turn", () => {
    expect(OUTLINE_SYSTEM).not.toContain(brief.goal);
    const prompt = outlineUserPrompt(brief, sentences);
    expect(prompt).toContain("Plan a 5-slide deck.");
    expect(prompt).toContain("Goal: Raise a $2M seed round");
    expect(prompt).toContain("[3] Customers cut idle time by 52% in their first quarter.");
  });
});

describe("planOutline", () => {
  function fakeDeps(replies: unknown[]) {
    const requests: { messages: { role: string; content: string }[]; model: string }[] = [];
    const create = vi.fn(async (params: (typeof requests)[number]) => {
      requests.push(structuredClone(params));
      return {
        model: params.model,
        stop_reason: "end_turn",
        stop_details: null,
        content: [{ type: "text", text: JSON.stringify(replies[requests.length - 1]) }],
        usage: { input_tokens: 2000, output_tokens: 600, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
      };
    });
    const logged: { action: string; outcome: string }[] = [];
    const deps = {
      anthropic: { beta: { messages: { create } } },
      logUsage: async (e: { action: string; outcome: string }) => void logged.push(e),
    } as unknown as AiDeps;
    return { deps, requests, logged };
  }

  it("plans with the strong model and returns the sentences the refs point to", async () => {
    const { deps, requests, logged } = fakeDeps([good]);
    const out = await planOutline("user_a", brief, SOURCE, deps);
    expect(requests[0].model).toBe("claude-opus-5-5");
    expect(out.data.slides).toHaveLength(5);
    expect(out.sentences[2].text).toContain("52%");
    expect(out.promptVersion).toBe("outline-v1");
    expect(logged).toEqual([expect.objectContaining({ action: "outline", outcome: "ok" })]);
  });

  it("sends an invented number back to the model and accepts the fix", async () => {
    const invented = withSlide(2, { title: "Customers cut idle time by 60% in one quarter" });
    const { deps, requests, logged } = fakeDeps([invented, good]);
    const out = await planOutline("user_a", brief, SOURCE, deps);
    expect(out.attempts).toBe(2);
    expect(requests[1].messages[2].content).toContain("slides.2.sourceRefs: Numbers 60 don't appear in the cited sentences");
    expect(logged.map((l) => l.outcome)).toEqual(["invalid", "ok"]);
  });
});

describe("structured output format", () => {
  it("the per-document outline schema converts to a JSON schema with the id range", async () => {
    const { betaZodOutputFormat } = await import("@anthropic-ai/sdk/helpers/beta/zod");
    const fmt = betaZodOutputFormat(outlineSchemaFor(sentences, 5));
    const json = JSON.stringify(fmt.schema);
    expect(fmt.type).toBe("json_schema");
    expect(json).toContain("closing_ask");
    expect(json).toContain("sourceRefs");
  });
});
