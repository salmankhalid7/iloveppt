import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { getDb } from "@/db";
import { usageEvents, type UsageEvent } from "@/db/schema";
import { costUsd, modelFor, type ModelTier, type TokenUsage } from "./models";

/**
 * The one way the app calls an LLM (PLAN.md §7):
 * - routes to a model by tier (strong / cheap)
 * - asks for structured JSON shaped by a Zod schema
 * - validates with the full Zod schema (including word-limit refinements the
 *   JSON schema can't express) and retries once, telling the model what failed
 * - logs every call's real tokens and cost to usage_events, failures included
 *
 * The SDK itself retries rate limits, 5xx and network errors (maxRetries).
 */

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

export interface StructuredRequest<S extends z.ZodType> {
  /** Clerk user id the cost is charged to. */
  userId: string;
  /** Pipeline step, stored in usage_events.action. */
  action: string;
  tier: ModelTier;
  schema: S;
  /** Stable instructions (cached). Load from src/ai/prompts/, not inline. */
  system: string;
  /** The per-request input. */
  prompt: string;
  /** Images shown before the prompt (the vision quality check sends rendered slides). */
  images?: { mediaType: "image/png" | "image/jpeg"; base64: string }[];
  effort?: Effort;
  maxTokens?: number;
}

export interface StructuredResult<T> {
  data: T;
  model: string;
  attempts: number;
  usage: TokenUsage;
  costUsd: number;
}

export class AiRefusalError extends Error {
  constructor(public readonly category: string | null) {
    super(`The model declined this request${category ? ` (${category})` : ""}`);
    this.name = "AiRefusalError";
  }
}

export class AiOutputError extends Error {
  constructor(
    message: string,
    public readonly reason: "invalid" | "truncated",
  ) {
    super(message);
    this.name = "AiOutputError";
  }
}

/** Effort when the caller doesn't say: planning needs depth; writing is simple. */
const DEFAULT_EFFORT: Record<ModelTier, Effort> = { strong: "high", cheap: "medium" };
/** Non-streaming default that stays under SDK HTTP timeouts. */
const DEFAULT_MAX_TOKENS = 16_000;
/** Opus-tier models: on a policy decline the API reruns on a routed fallback model. */
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

/** Things the client talks to; swapped out in tests. */
export interface AiDeps {
  anthropic: Pick<Anthropic, "beta">;
  logUsage: (event: UsageEvent) => Promise<void>;
}

let defaultDeps: AiDeps | undefined;

function getDefaultDeps(): AiDeps {
  defaultDeps ??= {
    // Reads ANTHROPIC_API_KEY from the environment.
    anthropic: new Anthropic({ maxRetries: 2 }),
    logUsage: async (event) => {
      try {
        await getDb().insert(usageEvents).values(event);
      } catch (err) {
        // Never lose the user's result because logging failed; but say so loudly.
        console.error("usage_events insert failed", err);
      }
    },
  };
  return defaultDeps;
}

function usageOf(u: Anthropic.Beta.BetaUsage): TokenUsage {
  return {
    inputTokens: u.input_tokens ?? 0,
    outputTokens: u.output_tokens ?? 0,
    cacheReadTokens: u.cache_read_input_tokens ?? 0,
    cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
  };
}

function addUsage(a: TokenUsage, b: TokenUsage): TokenUsage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
    cacheWriteTokens: a.cacheWriteTokens + b.cacheWriteTokens,
  };
}

/** Short, model-readable description of what failed validation. */
export function describeIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 20)
    .map((i) => `- ${i.path.length ? i.path.join(".") : "(root)"}: ${i.message}`)
    .join("\n");
}

function parseJson(text: string): { ok: true; value: unknown } | { ok: false; message: string } {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (err) {
    return { ok: false, message: `Output was not valid JSON: ${(err as Error).message}` };
  }
}

const MAX_ATTEMPTS = 2; // first try + one retry with the validation error

export async function generateStructured<S extends z.ZodType>(
  req: StructuredRequest<S>,
  deps: AiDeps = getDefaultDeps(),
): Promise<StructuredResult<z.infer<S>>> {
  const model = modelFor(req.tier);
  // Use the SDK's Zod → JSON Schema conversion, but validate ourselves so a
  // failed parse never loses the response (and its cost) and can be retried.
  const { type, schema: jsonSchema } = betaZodOutputFormat(req.schema);
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    {
      role: "user",
      content: req.images?.length
        ? [
            ...req.images.map((img) => ({ type: "image" as const, source: { type: "base64" as const, media_type: img.mediaType, data: img.base64 } })),
            { type: "text" as const, text: req.prompt },
          ]
        : req.prompt,
    },
  ];
  const isStrong = req.tier === "strong";

  let total: TokenUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
  let totalCost = 0;
  let lastProblem = "";

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const response = await deps.anthropic.beta.messages.create({
      model,
      max_tokens: req.maxTokens ?? DEFAULT_MAX_TOKENS,
      system: [{ type: "text", text: req.system, cache_control: { type: "ephemeral" } }],
      messages,
      output_config: { format: { type, schema: jsonSchema }, effort: req.effort ?? DEFAULT_EFFORT[req.tier] },
      ...(isStrong ? { betas: [FALLBACK_BETA], fallbacks: "default" as const } : {}),
    });

    const usage = usageOf(response.usage);
    // Price by the model that actually served the call (a fallback may have run).
    const cost = costUsd(response.model, usage);
    total = addUsage(total, usage);
    totalCost += cost;

    const log = (outcome: string) =>
      deps.logUsage({
        userId: req.userId,
        action: req.action,
        model: response.model,
        ...usage,
        costUsd: cost.toFixed(6),
        outcome,
      });

    if (response.stop_reason === "refusal") {
      await log("refusal");
      throw new AiRefusalError(response.stop_details?.category ?? null);
    }
    if (response.stop_reason === "max_tokens") {
      await log("truncated");
      throw new AiOutputError(`Output hit the ${req.maxTokens ?? DEFAULT_MAX_TOKENS}-token limit`, "truncated");
    }

    const text = response.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");

    const json = parseJson(text);
    const parsed = json.ok ? req.schema.safeParse(json.value) : null;
    if (parsed?.success) {
      await log("ok");
      return { data: parsed.data, model: response.model, attempts: attempt, usage: total, costUsd: Number(totalCost.toFixed(6)) };
    }

    await log("invalid");
    lastProblem = json.ok ? describeIssues(parsed!.error) : json.message;
    // Retry once: show the model its own answer and exactly what to fix.
    messages.push(
      { role: "assistant", content: text || "(empty response)" },
      {
        role: "user",
        content: `Your JSON did not pass validation:\n${lastProblem}\n\nReturn the complete corrected JSON. Shorten text that is over a limit; do not drop required fields.`,
      },
    );
  }

  throw new AiOutputError(`Output failed validation after ${MAX_ATTEMPTS} attempts:\n${lastProblem}`, "invalid");
}
