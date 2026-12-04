import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { AiOutputError, AiRefusalError, generateStructured, type AiDeps } from "@/ai/client";
import { costUsd, DEFAULT_MODELS, modelFor } from "@/ai/models";
import { SlideSchema } from "@/slides/schema";

const Title = z.object({
  title: z
    .string()
    .refine((s) => s.split(/\s+/).length <= 5, "Title has too many words; max 5"),
});

type Reply = {
  text?: string;
  stop_reason?: string;
  model?: string;
  stop_details?: { category: string | null } | null;
  usage?: Partial<{ input_tokens: number; output_tokens: number; cache_read_input_tokens: number; cache_creation_input_tokens: number }>;
};

/** A fake SDK that returns `replies` in order and records every request. */
function fakeDeps(replies: Reply[]) {
  const requests: Record<string, unknown>[] = [];
  const logged: Record<string, unknown>[] = [];
  const create = vi.fn(async (params: Record<string, unknown>) => {
    requests.push(structuredClone(params));
    const r = replies[requests.length - 1];
    return {
      model: r.model ?? params.model,
      stop_reason: r.stop_reason ?? "end_turn",
      stop_details: r.stop_details ?? null,
      content: [
        { type: "thinking", thinking: "" },
        ...(r.text !== undefined ? [{ type: "text", text: r.text }] : []),
      ],
      usage: { input_tokens: 1000, output_tokens: 200, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, ...r.usage },
    };
  });
  const deps = {
    anthropic: { beta: { messages: { create } } },
    logUsage: async (e: Record<string, unknown>) => void logged.push(e),
  } as unknown as AiDeps;
  return { deps, requests, logged, create };
}

const base = { userId: "user_a", action: "test", system: "You write titles.", prompt: "Write a title." };

afterEach(() => {
  delete process.env.AI_MODEL_STRONG;
  delete process.env.AI_MODEL_CHEAP;
});

describe("model routing", () => {
  it("uses Opus 5.5 for strong and Haiku 5.5 for cheap by default", () => {
    expect(modelFor("strong")).toBe("claude-opus-5-5");
    expect(modelFor("cheap")).toBe("claude-haiku-5-5");
  });

  it("can be overridden from the environment", () => {
    process.env.AI_MODEL_CHEAP = "claude-sonnet-5-5";
    expect(modelFor("cheap")).toBe("claude-sonnet-5-5");
  });

  it("sends structured-output format, cached system prompt and tier effort", async () => {
    const { deps, requests } = fakeDeps([{ text: '{"title":"Short and clear"}' }]);
    await generateStructured({ ...base, tier: "cheap", schema: Title }, deps);
    const req = requests[0] as {
      model: string;
      system: { cache_control: unknown }[];
      output_config: { format: { type: string; schema: unknown }; effort: string };
      fallbacks?: unknown;
    };
    expect(req.model).toBe(DEFAULT_MODELS.cheap);
    expect(req.system[0].cache_control).toEqual({ type: "ephemeral" });
    expect(req.output_config.format.type).toBe("json_schema");
    expect(req.output_config.effort).toBe("medium");
    // Haiku has no server-side fallback.
    expect(req.fallbacks).toBeUndefined();
  });

  it("enables server-side refusal fallbacks on the strong tier", async () => {
    const { deps, requests } = fakeDeps([{ text: '{"title":"Plan"}' }]);
    await generateStructured({ ...base, tier: "strong", schema: Title }, deps);
    expect(requests[0]).toMatchObject({
      model: "claude-opus-5-5",
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "high" },
    });
  });
});

describe("validation and retry", () => {
  it("returns parsed data on the first valid answer and logs one ok event", async () => {
    const { deps, logged } = fakeDeps([{ text: '{"title":"Short and clear"}' }]);
    const r = await generateStructured({ ...base, tier: "cheap", schema: Title }, deps);
    expect(r.data).toEqual({ title: "Short and clear" });
    expect(r.attempts).toBe(1);
    expect(logged).toHaveLength(1);
    expect(logged[0]).toMatchObject({ userId: "user_a", action: "test", model: "claude-haiku-5-5", outcome: "ok", inputTokens: 1000, outputTokens: 200 });
  });

  it("retries once with the exact validation error, then succeeds", async () => {
    const { deps, requests, logged } = fakeDeps([
      { text: '{"title":"This title is far too long to fit"}' },
      { text: '{"title":"Now it fits"}' },
    ]);
    const r = await generateStructured({ ...base, tier: "cheap", schema: Title }, deps);
    expect(r.data.title).toBe("Now it fits");
    expect(r.attempts).toBe(2);
    // Second request carries the bad answer and the reason it failed.
    const msgs = (requests[1] as { messages: { role: string; content: string }[] }).messages;
    expect(msgs.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(msgs[2].content).toContain("title: Title has too many words; max 5");
    // Both calls are logged and costed.
    expect(logged.map((l) => l.outcome)).toEqual(["invalid", "ok"]);
    expect(r.usage.inputTokens).toBe(2000);
  });

  it("handles non-JSON output the same way", async () => {
    const { deps, requests } = fakeDeps([{ text: "Sure! Here is a title" }, { text: '{"title":"Fixed"}' }]);
    await generateStructured({ ...base, tier: "cheap", schema: Title }, deps);
    expect((requests[1] as { messages: { content: string }[] }).messages[2].content).toContain("not valid JSON");
  });

  it("gives up after the retry with the last problem", async () => {
    const { deps, logged } = fakeDeps([
      { text: '{"title":"one two three four five six"}' },
      { text: '{"title":"still one two three four five six"}' },
    ]);
    await expect(generateStructured({ ...base, tier: "cheap", schema: Title }, deps)).rejects.toThrow(AiOutputError);
    expect(logged.map((l) => l.outcome)).toEqual(["invalid", "invalid"]);
  });
});

describe("stop reasons", () => {
  it("throws AiRefusalError on refusal and still logs the cost", async () => {
    const { deps, logged } = fakeDeps([{ stop_reason: "refusal", stop_details: { category: "cyber" } }]);
    const err = await generateStructured({ ...base, tier: "strong", schema: Title }, deps).catch((e) => e);
    expect(err).toBeInstanceOf(AiRefusalError);
    expect(err.category).toBe("cyber");
    expect(logged[0]).toMatchObject({ outcome: "refusal" });
  });

  it("throws on truncation instead of parsing half a JSON document", async () => {
    const { deps, logged, create } = fakeDeps([{ stop_reason: "max_tokens", text: '{"title":"Hal' }]);
    const err = await generateStructured({ ...base, tier: "cheap", schema: Title }, deps).catch((e) => e);
    expect(err).toBeInstanceOf(AiOutputError);
    expect(err.reason).toBe("truncated");
    expect(create).toHaveBeenCalledOnce();
    expect(logged[0]).toMatchObject({ outcome: "truncated" });
  });

  it("prices by the model that actually served the call", async () => {
    const { deps, logged } = fakeDeps([{ text: '{"title":"Plan"}', model: "claude-opus-4-8" }]);
    const r = await generateStructured({ ...base, tier: "strong", schema: Title }, deps);
    expect(r.model).toBe("claude-opus-4-8");
    expect(logged[0]).toMatchObject({ model: "claude-opus-4-8", costUsd: costUsd("claude-opus-4-8", { inputTokens: 1000, outputTokens: 200, cacheReadTokens: 0, cacheWriteTokens: 0 }).toFixed(6) });
  });
});

describe("costUsd", () => {
  const u = (input: number, output: number, cacheRead = 0, cacheWrite = 0) => ({
    inputTokens: input,
    outputTokens: output,
    cacheReadTokens: cacheRead,
    cacheWriteTokens: cacheWrite,
  });

  it("uses per-million prices", () => {
    expect(costUsd("claude-opus-5-5", u(1_000_000, 0))).toBe(4);
    expect(costUsd("claude-opus-5-5", u(0, 1_000_000))).toBe(20);
    expect(costUsd("claude-opus-5-5", u(0, 0, 1_000_000))).toBe(0.2);
    expect(costUsd("claude-opus-5-5", u(0, 0, 0, 1_000_000))).toBe(5); // 1.25× input
  });

  it("applies Haiku's long-prompt prices above 100K input tokens", () => {
    expect(costUsd("claude-haiku-5-5", u(100_000, 1_000_000))).toBeCloseTo(0.01 + 0.5, 6);
    expect(costUsd("claude-haiku-5-5", u(200_000, 1_000_000))).toBeCloseTo(0.1 + 2.5, 6);
  });

  it("never under-reports an unknown model", () => {
    expect(costUsd("claude-mystery-9", u(1_000_000, 0))).toBeGreaterThanOrEqual(5);
  });
});

describe("schemas the pipeline will send", () => {
  it("SlideSchema converts to a structured-output JSON schema", () => {
    const fmt = betaZodOutputFormat(SlideSchema);
    expect(fmt.type).toBe("json_schema");
    expect(JSON.stringify(fmt.schema)).toContain("three_points");
  });
});
