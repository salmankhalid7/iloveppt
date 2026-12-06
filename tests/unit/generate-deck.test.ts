import { describe, expect, it, vi } from "vitest";
import Anthropic from "@anthropic-ai/sdk";
import type { AiDeps } from "@/ai/client";
import { AiOutputError, AiRefusalError } from "@/ai/client";
import { generateDeck, isStale, userMessage, type GenerationState } from "@/ai/generateDeck";
import type { Outline } from "@/ai/outline";
import { CONTENT_SYSTEM } from "@/ai/prompts/content";
import { OUTLINE_SYSTEM } from "@/ai/prompts/outline";
import { DeckSchema, type DeckContent } from "@/slides/schema";

vi.mock("@/db", () => ({ getDb: () => ({}) }));
vi.mock("@clerk/nextjs/server", () => ({ auth: Object.assign(vi.fn(), { protect: vi.fn() }), currentUser: vi.fn() }));
const { effectiveStatus } = await import("@/lib/generation");

const SOURCE = [
  "Kestrel helps utilities schedule field technicians.",
  "Technicians spend half their day waiting.",
  "Customers cut idle time by 52% in their first quarter.",
  "The pilot covered 140 utility companies over 90 days.",
  "Annual recurring revenue grew from $0.4M in Q1 to $1.3M in Q4.",
  "We are raising $2M to reach fifty customers.",
].join(" ");

const outline: Outline = {
  deckTitle: "Kestrel seed pitch",
  slides: [
    { type: "title", title: "Field service without the idle time", keyPoint: "Promise.", sourceRefs: [] },
    { type: "statement", title: "Technicians spend half their day waiting, not working", keyPoint: "Problem.", sourceRefs: [2] },
    { type: "big_stat", title: "Customers cut idle time by 52% in one quarter", keyPoint: "Proof.", sourceRefs: [3, 4] },
    { type: "chart_takeaway", title: "Recurring revenue tripled within the year", keyPoint: "ARR.", sourceRefs: [5] },
    { type: "closing_ask", title: "We're raising $2M to reach fifty customers", keyPoint: "Ask.", sourceRefs: [6] },
  ],
};
const content: Record<string, unknown> = {
  [outline.slides[0].title]: { subtitle: "Seed round", sourceRefs: [] },
  [outline.slides[1].title]: { sourceRefs: [2] },
  [outline.slides[2].title]: { stat: { value: "52%", label: "less idle time" }, points: ["Across 140 utilities over 90 days"], sourceRefs: [3, 4] },
  [outline.slides[3].title]: {
    chart: { kind: "column", categories: ["Q1", "Q4"], series: [{ name: "ARR", values: [0.4, 1.3] }], unit: "$M", highlight: 1 },
    takeaway: "Growth came after the self-serve launch",
    sourceRefs: [5],
  },
  [outline.slides[4].title]: { points: ["Reach fifty customers"], sourceRefs: [6] },
};

/** Fake SDK that answers by pipeline stage (recognised from the system prompt). */
function fakeDeps(opts: { planner?: () => unknown; fail?: Error } = {}) {
  const create = vi.fn(async (p: { model: string; system: { text: string }[]; messages: { content: string }[] }) => {
    if (opts.fail) throw opts.fail;
    const system = p.system[0].text;
    let answer: unknown;
    if (system === OUTLINE_SYSTEM) answer = opts.planner ? opts.planner() : outline;
    else if (system === CONTENT_SYSTEM) answer = content[p.messages[0].content.match(/Title \(fixed, don't rewrite\): (.*)/)![1]];
    else throw new Error("unexpected stage");
    return {
      model: p.model,
      stop_reason: "end_turn",
      stop_details: null,
      content: [{ type: "text", text: JSON.stringify(answer) }],
      usage: { input_tokens: 1000, output_tokens: 200, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
    };
  });
  return { anthropic: { beta: { messages: { create } } }, logUsage: async () => {} } as unknown as AiDeps;
}

function recordingStore() {
  const states: GenerationState[] = [];
  let finished: { deck: DeckContent; state: GenerationState } | undefined;
  let failed: GenerationState | undefined;
  return {
    store: {
      progress: async (s: GenerationState) => void states.push(s),
      finish: async (deck: DeckContent, state: GenerationState) => void (finished = { deck, state }),
      fail: async (s: GenerationState) => void (failed = s),
    },
    states,
    get finished() {
      return finished;
    },
    get failed() {
      return failed;
    },
  };
}

const brief = { audience: "Seed investors", goal: "Raise $2M", slideCount: 5, styleFamily: "editorial_dark" as const };

describe("generateDeck", () => {
  it("plans, writes, fits and saves a valid deck, reporting progress in order", async () => {
    const rec = recordingStore();
    await generateDeck("user_a", brief, SOURCE, rec.store, fakeDeps());

    expect(rec.failed).toBeUndefined();
    const { deck, state } = rec.finished!;
    expect(DeckSchema.parse(deck)).toEqual(deck);
    expect(deck.slides.map((s) => s.type)).toEqual(outline.slides.map((s) => s.type));
    expect(deck.title).toBe("Kestrel seed pitch");
    expect(state).toMatchObject({ stage: "done", done: 5, total: 5 });
    expect(state.report).toMatchObject({ fallbacks: [], overflowing: [], repeats: [] });
    expect(state.report!.promptVersions).toEqual({ outline: "outline-v1", content: "content-v1", fit: "fit-v1", quality: "quality-v1" });
    expect(state.report!.costUsd).toBeGreaterThan(0);

    const stages = rec.states.map((s) => s.stage);
    expect(stages[0]).toBe("planning");
    expect(stages.indexOf("writing")).toBeLessThan(stages.indexOf("fitting"));
    expect(stages.indexOf("fitting")).toBeLessThan(stages.indexOf("checking"));
    // One progress update per written slide.
    expect(rec.states.filter((s) => s.stage === "writing" && s.done > 0).map((s) => s.done)).toEqual([1, 2, 3, 4, 5]);
  });

  it("stores a user-safe error when the planner can't produce a valid outline", async () => {
    const rec = recordingStore();
    const broken = { ...outline, slides: outline.slides.slice(1) }; // no title slide, twice
    await generateDeck("user_a", brief, SOURCE, rec.store, fakeDeps({ planner: () => broken }));
    expect(rec.finished).toBeUndefined();
    expect(rec.failed).toMatchObject({ stage: "failed", error: expect.stringContaining("couldn't build a valid deck outline") });
  });

  it("fails cleanly (never throws) on infrastructure errors", async () => {
    const rec = recordingStore();
    await expect(
      generateDeck("user_a", brief, SOURCE, rec.store, fakeDeps({ fail: new Error("ECONNRESET") })),
    ).resolves.toBeUndefined();
    expect(rec.failed?.error).toBe("Something went wrong while generating this deck. Please try again.");
  });
});

describe("userMessage", () => {
  it("explains each kind of failure without leaking internals", () => {
    expect(userMessage(new AiRefusalError("cyber"))).toMatch(/declined/);
    expect(userMessage(new AiOutputError("x", "invalid"))).toMatch(/valid deck outline/);
    const headers = new Headers();
    expect(userMessage(new Anthropic.AuthenticationError(401, undefined, "bad key", headers))).toMatch(/API key/);
    expect(userMessage(new Anthropic.RateLimitError(429, undefined, "slow down", headers))).toMatch(/busy/);
    expect(userMessage(new Error("secret internal detail"))).not.toContain("secret");
  });
});

describe("stale generations", () => {
  const at = (iso: string): GenerationState => ({ stage: "writing", done: 2, total: 10, startedAt: iso, updatedAt: iso });

  it("treats a generation with no progress for 10 minutes as failed", () => {
    const now = Date.parse("2026-12-05T12:00:00Z");
    expect(isStale(at("2026-12-05T11:55:00Z"), now)).toBe(false);
    expect(isStale(at("2026-12-05T11:49:00Z"), now)).toBe(true);
    expect(effectiveStatus("generating", at("2026-12-05T11:49:00Z"), now)).toMatchObject({
      status: "failed",
      generation: { stage: "failed", error: expect.stringContaining("stopped responding") },
    });
    expect(effectiveStatus("generating", at("2026-12-05T11:59:00Z"), now).status).toBe("generating");
  });

  it("handles hand-made decks with no generation record", () => {
    expect(effectiveStatus("ready", null)).toEqual({ status: "ready", generation: null });
  });
});
