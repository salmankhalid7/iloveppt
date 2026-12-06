import { hexToRgb, type Hex } from "@/slides/color";

/**
 * "Extract colours from a website" (PLAN.md Phase 5), the pure part: given a
 * page's HTML and stylesheets, find its brand colours. The theme-color meta
 * tag counts most; then every colour in the CSS, weighted by use. Greys,
 * near-white and near-black are skipped (they're text and backgrounds, not
 * brand), and near-duplicates are merged.
 */

export interface SiteColors {
  primary: Hex | null;
  accent: Hex | null;
  /** Up to 6 candidates, most used first, for the user to choose from. */
  palette: Hex[];
}

const toHex = (r: number, g: number, b: number): Hex =>
  `#${[r, g, b].map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, "0")).join("").toUpperCase()}` as Hex;

function parseColor(raw: string): Hex | null {
  const s = raw.trim().toLowerCase();
  let m = /^#([0-9a-f]{3})$/.exec(s);
  if (m) return toHex(...(m[1].split("").map((c) => parseInt(c + c, 16)) as [number, number, number]));
  m = /^#([0-9a-f]{6})$/.exec(s);
  if (m) return `#${m[1].toUpperCase()}` as Hex;
  m = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*(?:[,/]\s*([\d.]+%?))?\s*\)$/.exec(s);
  if (m) {
    if (m[4] !== undefined && parseFloat(m[4]) < (m[4].endsWith("%") ? 50 : 0.5)) return null; // mostly transparent
    return toHex(+m[1], +m[2], +m[3]);
  }
  return null;
}

function hsl(hex: Hex): { h: number; s: number; l: number } {
  const [r, g, b] = hexToRgb(hex).map((c) => c / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

const isBrandish = (hex: Hex) => {
  const { s, l } = hsl(hex);
  return s >= 0.25 && l >= 0.12 && l <= 0.88;
};

const distance = (a: Hex, b: Hex) => {
  const [x, y] = [hexToRgb(a), hexToRgb(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};

const hueGap = (a: Hex, b: Hex) => {
  const d = Math.abs(hsl(a).h - hsl(b).h);
  return Math.min(d, 360 - d);
};

const COLOR_RE = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|rgba?\([^)]{5,40}\)/g;

export function pickSiteColors(html: string, stylesheets: string[] = []): SiteColors {
  const weights = new Map<Hex, number>();
  const add = (hex: Hex | null, w: number) => {
    if (!hex || !isBrandish(hex)) return;
    // Merge into a near-identical colour already seen.
    const near = [...weights.keys()].find((k) => distance(k, hex) < 28);
    const key = near ?? hex;
    weights.set(key, (weights.get(key) ?? 0) + w);
  };

  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    const name = /\bname\s*=\s*["']?([^"'\s>]+)/i.exec(tag)?.[1]?.toLowerCase();
    const content = /\bcontent\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    if (!content) continue;
    if (name === "theme-color") add(parseColor(content), 40);
    else if (name === "msapplication-tilecolor") add(parseColor(content), 15);
  }
  const inline = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
  const attrs = [...html.matchAll(/\bstyle\s*=\s*["']([^"']*)["']/gi)].map((m) => m[1]).join("\n");
  for (const css of [inline, attrs, ...stylesheets]) {
    for (const m of css.matchAll(COLOR_RE)) add(parseColor(m[0]), 1);
  }

  const palette = [...weights.entries()].sort((a, b) => b[1] - a[1]).map(([hex]) => hex).slice(0, 6);
  const primary = palette[0] ?? null;
  const accent = primary ? (palette.find((c) => c !== primary && hueGap(c, primary) >= 30) ?? null) : null;
  return { primary, accent, palette };
}

/** Same-origin stylesheet URLs linked from the page (the fetcher limits how many). */
export function stylesheetLinks(html: string, base: URL): URL[] {
  const out: URL[] = [];
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/\brel\s*=\s*["']?[^"'>]*stylesheet/i.test(tag)) continue;
    const href = /\bhref\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    if (!href) continue;
    try {
      const url = new URL(href, base);
      if (url.origin === base.origin) out.push(url);
    } catch {
      // ignore bad hrefs
    }
  }
  return out;
}
