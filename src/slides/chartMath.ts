/**
 * Chart maths shared by the on-screen chart and (Phase 3) the PPTX exporter,
 * so both show the same axis range and the same number formatting.
 */

export interface Scale {
  min: number;
  max: number;
  step: number;
  ticks: number[];
}

/** Round a raw step up to 1, 2, 2.5 or 5 × 10^k. */
export function niceStep(raw: number): number {
  if (!(raw > 0) || !Number.isFinite(raw)) return 1;
  const exp = Math.floor(Math.log10(raw));
  const base = 10 ** exp;
  const f = raw / base;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * base;
}

/**
 * Axis range covering all values, always including zero (bars must start at
 * the baseline), with about `targetTicks` round-numbered intervals.
 */
export function niceScale(values: number[], targetTicks = 4): Scale {
  let lo = Math.min(0, ...values);
  let hi = Math.max(0, ...values);
  if (lo === hi) hi = lo + 1;
  const step = niceStep((hi - lo) / targetTicks);
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  // Round to avoid 0.30000000000000004-style ticks.
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toPrecision(12)));
  return { min: lo, max: hi, step, ticks };
}

/** 0 at `min`, 1 at `max`. */
export function normalise(value: number, scale: Pick<Scale, "min" | "max">): number {
  return (value - scale.min) / (scale.max - scale.min);
}

const CURRENCY = /^[$€£¥₹]/;

/**
 * "3.6" + "$M" → "$3.6M", 52 + "%" → "52%", 1200 + "users" → "1,200 users".
 * At most one decimal place, thousands separators.
 */
export function formatValue(value: number, unit?: string): string {
  const abs = Math.abs(value);
  const num = abs.toLocaleString("en-US", { maximumFractionDigits: 1 });
  const sign = value < 0 ? "−" : "";
  if (!unit) return sign + num;
  if (CURRENCY.test(unit)) return `${sign}${unit[0]}${num}${unit.slice(1)}`;
  if (unit === "%" || unit === "x" || unit === "×") return `${sign}${num}${unit}`;
  return `${sign}${num} ${unit}`;
}

export interface PieSlice {
  index: number;
  value: number;
  share: number;
  startAngle: number;
  endAngle: number;
}

/** Slices clockwise from 12 o'clock, angles in radians. */
export function pieSlices(values: number[]): PieSlice[] {
  const total = values.reduce((a, b) => a + b, 0);
  let angle = 0;
  return values.map((value, index) => {
    const share = total > 0 ? value / total : 0;
    const startAngle = angle;
    angle += share * 2 * Math.PI;
    return { index, value, share, startAngle, endAngle: angle };
  });
}

/** SVG path for a donut slice centred on (cx, cy). */
export function donutPath(cx: number, cy: number, r: number, inner: number, start: number, end: number): string {
  // A full circle can't be drawn as one arc; split it.
  if (end - start >= 2 * Math.PI - 1e-9) {
    const mid = start + Math.PI;
    return donutPath(cx, cy, r, inner, start, mid) + " " + donutPath(cx, cy, r, inner, mid, end);
  }
  const pt = (radius: number, a: number) =>
    `${(cx + radius * Math.sin(a)).toFixed(2)} ${(cy - radius * Math.cos(a)).toFixed(2)}`;
  const large = end - start > Math.PI ? 1 : 0;
  return [
    `M ${pt(r, start)}`,
    `A ${r} ${r} 0 ${large} 1 ${pt(r, end)}`,
    `L ${pt(inner, end)}`,
    `A ${inner} ${inner} 0 ${large} 0 ${pt(inner, start)}`,
    "Z",
  ].join(" ");
}
