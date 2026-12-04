import path from "node:path";
import * as fontkit from "fontkit";
import { STYLE_FAMILIES, TYPE, type TypeRole } from "./tokens";
import type { StyleFamily } from "./schema";

/**
 * Server-side text measurement with the real slide fonts (PLAN.md §6.5).
 * Uses the same WOFF2 files the editor serves (@fontsource), shaped with
 * kerning by fontkit, so widths match the browser closely.
 *
 * Only the Latin subset is loaded; other scripts measure with the .notdef
 * width, which the quality check (real render) catches.
 */

const FONT_FILES: Record<string, Record<number, string>> = {
  Inter: {
    400: "@fontsource/inter/files/inter-latin-400-normal.woff2",
    600: "@fontsource/inter/files/inter-latin-600-normal.woff2",
    700: "@fontsource/inter/files/inter-latin-700-normal.woff2",
  },
  "Playfair Display": {
    600: "@fontsource/playfair-display/files/playfair-display-latin-600-normal.woff2",
    700: "@fontsource/playfair-display/files/playfair-display-latin-700-normal.woff2",
  },
};

const cache = new Map<string, fontkit.Font>();

function loadFont(family: string, weight: number): fontkit.Font {
  const weights = FONT_FILES[family];
  if (!weights) throw new Error(`No metrics for font "${family}"`);
  // Same rule as the browser: nearest available weight.
  const best = Object.keys(weights)
    .map(Number)
    .sort((a, b) => Math.abs(a - weight) - Math.abs(b - weight))[0];
  const key = `${family}:${best}`;
  let font = cache.get(key);
  if (!font) {
    // Resolved from the project root, not via import.meta.url, which bundlers
    // rewrite. These files are listed in next.config outputFileTracingIncludes.
    font = fontkit.openSync(path.join(process.cwd(), "node_modules", weights[best])) as fontkit.Font;
    cache.set(key, font);
  }
  return font;
}

export interface TextStyle {
  family: string;
  weight: number;
  size: number;
  /** em, like CSS letter-spacing */
  tracking: number;
  uppercase: boolean;
}

/** The concrete font style a type role renders with in a style family. */
export function styleFor(role: TypeRole, family: StyleFamily, weightOverride?: number): TextStyle {
  const t = TYPE[role];
  return {
    family: STYLE_FAMILIES[family].fonts[t.font].family,
    weight: weightOverride ?? t.weight,
    size: t.size,
    tracking: t.tracking,
    uppercase: !!t.uppercase,
  };
}

/** Rendered width in px of one line of text. */
export function textWidth(text: string, style: TextStyle): number {
  if (!text) return 0;
  const font = loadFont(style.family, style.weight);
  const shown = style.uppercase ? text.toUpperCase() : text;
  // Slides render with font-variant-numeric: lining-nums (text.ts), so measure with lnum.
  const run = font.layout(shown, ["lnum"]);
  const glyphs = (run.advanceWidth * style.size) / font.unitsPerEm;
  // CSS letter-spacing is added after every character.
  return glyphs + style.tracking * style.size * [...shown].length;
}

export interface Wrapped {
  lines: string[];
  /** A single word is wider than the box (it would stick out). */
  wordTooWide: boolean;
}

/**
 * Greedy line wrapping at spaces, as the browser does for these layouts.
 * Non-breaking spaces and U+2011 hyphens (keepHyphens) never break.
 */
export function wrap(text: string, style: TextStyle, width: number): Wrapped {
  const words = text.trim().split(/[ \t\n]+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  let wordTooWide = false;
  for (const word of words) {
    if (textWidth(word, style) > width + 0.5) wordTooWide = true;
    const candidate = current ? `${current} ${word}` : word;
    if (!current || textWidth(candidate, style) <= width + 0.5) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return { lines, wordTooWide };
}

/** Average px per character for this text and style (for "about N characters" targets). */
export function averageCharWidth(text: string, style: TextStyle): number {
  const chars = [...text].length;
  return chars ? textWidth(text, style) / chars : style.size * 0.5;
}

/**
 * Where the first baseline sits inside a CSS line box of `lineHeight` px:
 * half-leading above the font's ascent (hhea metrics, as browsers use).
 */
export function baselineOffset(style: TextStyle, lineHeight: number): number {
  const font = loadFont(style.family, style.weight);
  const ascent = (font.ascent * style.size) / font.unitsPerEm;
  const descent = (Math.abs(font.descent) * style.size) / font.unitsPerEm;
  return (lineHeight - (ascent + descent)) / 2 + ascent;
}

/**
 * Where PowerPoint (and LibreOffice) put the first baseline in a paragraph
 * with "Exactly" line spacing: at the font's ascent share of the line. CSS
 * instead centres the font box in the line (baselineOffset). Their difference
 * is how far to move a text box so exported text lines up with the editor.
 */
export function exactSpacingBaseline(style: TextStyle, lineHeight: number): number {
  const font = loadFont(style.family, style.weight);
  const ascent = font.ascent;
  const descent = Math.abs(font.descent);
  return (lineHeight * ascent) / (ascent + descent);
}
