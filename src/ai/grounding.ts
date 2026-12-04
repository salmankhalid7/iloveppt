import type { Sentence } from "./sentences";

/**
 * Number grounding (PLAN.md §7): every number shown on a slide must appear in
 * a source sentence the slide cites. Numbers are compared by value, so "1,200",
 * "1200" and "$1.2K"-style rewrites are handled as described below.
 */

/** Digits with optional thousands separators and decimals: 52, 1,200, 3.6, .5 */
const NUMBER = /(?<![\w.])(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?|(?<![\w.])\.(\d+)/g;

export interface FoundNumber {
  /** As written, e.g. "1,200" or "3.6". */
  raw: string;
  value: number;
  /** True when it has a unit or decimal ($, %, M, x…), i.e. it's a fact, not a count. */
  qualified: boolean;
  /** With its currency sign and unit, as a reader sees it: "$1.3M", "52%". */
  display: string;
}

export function findNumbers(text: string): FoundNumber[] {
  const found: FoundNumber[] = [];
  for (const m of text.matchAll(NUMBER)) {
    const raw = m[0];
    const value = Number(raw.replace(/,/g, ""));
    if (!Number.isFinite(value)) continue;
    const before = text.slice(Math.max(0, m.index! - 1), m.index!);
    const after = text.slice(m.index! + raw.length, m.index! + raw.length + 2);
    const qualified =
      raw.includes(".") ||
      /[$€£¥]/.test(before) ||
      /^\s?(?:%|[kKmMbB]\b|bn|x\b|×)/.test(after);
    const unit = text.slice(m.index! + raw.length).match(/^(?:%|bn|[kKmMbB](?![a-z])|x(?![a-z])|×)/)?.[0] ?? "";
    const display = `${/[$€£¥]/.test(before) ? before : ""}${raw}${unit}`;
    found.push({ raw, value, qualified, display });
  }
  return found;
}

/**
 * Small whole numbers without a unit ("3 steps", "Top 5 risks") usually count
 * things on the slide rather than state a fact, so they don't need a source.
 */
export function needsSource(n: FoundNumber): boolean {
  return n.qualified || n.value > 10 || !Number.isInteger(n.value);
}

/**
 * Fields that hold metadata, not claims: who presents, when, how to get in
 * touch, and the source caption itself. Their numbers don't need citing.
 */
const NOT_CLAIMS = new Set(["id", "type", "sourceRefs", "notes", "presenter", "date", "contact", "source", "kind", "highlight", "unit", "variant"]);

/**
 * Everything on a slide that states a fact, as one string: text fields plus
 * chart values (so a chart can't show numbers the source doesn't have).
 */
export function slideFactText(slide: unknown): string {
  const parts: string[] = [];
  const walk = (value: unknown, key: string) => {
    if (NOT_CLAIMS.has(key)) return;
    if (typeof value === "string") parts.push(value);
    else if (typeof value === "number") parts.push(String(value));
    else if (Array.isArray(value)) value.forEach((v) => walk(v, ""));
    else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) walk(v, k);
  };
  walk(slide, "");
  return parts.join(" \n ");
}

/** "$1,300,000" in the source supports "1.3" with a "$M" unit (and K/B the same way). */
const SCALES = [1, 1e3, 1e6, 1e9, 1e-3, 1e-6, 1e-9];

/** Every value a sentence supports, at every scale. */
function supportedValues(sentence: Sentence): Set<number> {
  return new Set(findNumbers(sentence.text).flatMap((n) => SCALES.map((k) => Number((n.value * k).toPrecision(12)))));
}

/** Numbers in `text` that need a source but don't appear in any cited sentence. */
export function ungroundedNumbers(text: string, citedSentences: Sentence[]): string[] {
  const available = new Set(citedSentences.flatMap((s) => [...supportedValues(s)]));
  const missing: string[] = [];
  for (const n of findNumbers(text)) {
    if (needsSource(n) && !available.has(n.value) && !missing.includes(n.raw)) missing.push(n.raw);
  }
  return missing;
}

export interface NumberCheck {
  /** As shown on the slide, e.g. "$1.3M". */
  display: string;
  value: number;
  /** Cited sentences that contain this number; empty means unverified. */
  sentenceIds: number[];
}

export interface SlideVerification {
  /** The sentences the slide cites, in order (ids that don't exist are dropped). */
  cited: Sentence[];
  /** Every number on the slide that needs a source, once each. */
  numbers: NumberCheck[];
  unverified: NumberCheck[];
}

/**
 * Link each number on a slide to the cited sentences that contain it
 * (PLAN.md §7 "unverified number" check). Pure and cheap: runs on every view.
 */
export function verifySlide(slide: { sourceRefs?: number[] }, sentences: Sentence[]): SlideVerification {
  const byId = new Map(sentences.map((s) => [s.id, s]));
  const cited = [...new Set(slide.sourceRefs ?? [])]
    .sort((a, b) => a - b)
    .map((id) => byId.get(id))
    .filter((s): s is Sentence => !!s);
  const support = cited.map((s) => ({ id: s.id, values: supportedValues(s) }));

  const numbers: NumberCheck[] = [];
  for (const n of findNumbers(slideFactText(slide))) {
    if (!needsSource(n) || numbers.some((x) => x.value === n.value)) continue;
    numbers.push({ display: n.display, value: n.value, sentenceIds: support.filter((s) => s.values.has(n.value)).map((s) => s.id) });
  }
  return { cited, numbers, unverified: numbers.filter((n) => n.sentenceIds.length === 0) };
}
