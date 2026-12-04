/**
 * Model routing and pricing for the AI pipeline (PLAN.md §7).
 *
 * Two tiers: "strong" for planning and quality checks, "cheap" for per-slide
 * writing and shortening. Override with AI_MODEL_STRONG / AI_MODEL_CHEAP.
 *
 * Prices are USD per million tokens, first-party Claude API, as of Dec 2026.
 * Recheck before relying on them for billing.
 */

export type ModelTier = "strong" | "cheap";

export const DEFAULT_MODELS: Record<ModelTier, string> = {
  strong: "claude-opus-5-5",
  cheap: "claude-haiku-5-5",
};

export function modelFor(tier: ModelTier): string {
  const override = tier === "strong" ? process.env.AI_MODEL_STRONG : process.env.AI_MODEL_CHEAP;
  return override?.trim() || DEFAULT_MODELS[tier];
}

interface Price {
  input: number;
  output: number;
  /** Cache read price; defaults to 10% of input. */
  cacheRead?: number;
  /** Prompts above this many input tokens use `long` prices. */
  longAbove?: number;
  long?: { input: number; output: number };
}

export const PRICES: Record<string, Price> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, longAbove: 100_000, long: { input: 0.5, output: 2.5 } },
  // Possible server-side fallback targets and manual overrides.
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1 },
  "claude-opus-5": { input: 5, output: 25 },
  "claude-opus-4-8": { input: 5, output: 25 },
  "claude-sonnet-5": { input: 2, output: 10 },
};

/** Unknown models are priced at the most expensive known rate, so cost is never under-reported. */
const MOST_EXPENSIVE: Price = Object.values(PRICES).reduce((a, b) => (b.output > a.output ? b : a));

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

/** Cache writes (5-minute TTL) cost 1.25× input. */
const CACHE_WRITE_MULTIPLIER = 1.25;

export function costUsd(model: string, usage: TokenUsage): number {
  const price = PRICES[model] ?? MOST_EXPENSIVE;
  const promptTokens = usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens;
  const rates =
    price.longAbove !== undefined && price.long && promptTokens > price.longAbove
      ? { ...price, ...price.long }
      : price;
  const cacheRead = rates === price ? (price.cacheRead ?? price.input * 0.1) : rates.input * 0.1;

  const dollars =
    usage.inputTokens * rates.input +
    usage.outputTokens * rates.output +
    usage.cacheReadTokens * cacheRead +
    usage.cacheWriteTokens * rates.input * CACHE_WRITE_MULTIPLIER;
  // Per-million prices → dollars, rounded to the column's 6 decimal places.
  return Number((dollars / 1_000_000).toFixed(6));
}
