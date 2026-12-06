import { contrastRatio, hexToRgb, type Hex } from "./color";
import type { StyleFamily } from "./schema";

/**
 * Design tokens: the only source of sizes, spacing, type and colour for slide
 * layouts AND exporters. A layout that needs a number not in here should add a
 * token, not hard-code it. All units are px on the 1920×1080 canvas.
 * See PLAN.md §6.2.
 */

// ---------------------------------------------------------------------------
// Canvas and grid
// ---------------------------------------------------------------------------

export const CANVAS = { width: 1920, height: 1080 } as const;

/** Spacing step. Every gap, padding and offset is a multiple of this. */
export const UNIT = 8;

/** `space(3)` → 24px. */
export function space(steps: number): number {
  return steps * UNIT;
}

export const GRID = {
  columns: 12,
  /** Left/right page margin. */
  marginX: 120,
  /** Top/bottom page margin. */
  marginY: 96,
  gutter: 32,
} as const;

/** Content area inside the margins. */
export const CONTENT = {
  x: GRID.marginX,
  y: GRID.marginY,
  width: CANVAS.width - 2 * GRID.marginX, // 1680
  height: CANVAS.height - 2 * GRID.marginY, // 888
} as const;

/** One column's width: (1680 − 11 × 32) / 12 ≈ 110.67px. Not a whole number; that's fine. */
export const COLUMN_WIDTH = (CONTENT.width - (GRID.columns - 1) * GRID.gutter) / GRID.columns;

/**
 * Horizontal box for a run of grid columns. `start` is 1-based, so
 * `columns(1, 12)` is the full content width and `columns(7, 6)` the right half.
 */
export function columns(start: number, span: number): { x: number; width: number } {
  if (!Number.isInteger(start) || !Number.isInteger(span) || start < 1 || span < 1 || start + span - 1 > GRID.columns) {
    throw new Error(`Invalid grid span: start ${start}, span ${span}`);
  }
  return {
    x: GRID.marginX + (start - 1) * (COLUMN_WIDTH + GRID.gutter),
    width: span * COLUMN_WIDTH + (span - 1) * GRID.gutter,
  };
}

// ---------------------------------------------------------------------------
// Type scale
// ---------------------------------------------------------------------------

export type TypeRole = "stat" | "display" | "title" | "heading" | "body" | "label" | "caption";

export interface TypeStyle {
  size: number;
  /** Unitless multiplier, like CSS line-height. */
  lineHeight: number;
  /** Which of the family's two fonts. */
  font: "heading" | "body";
  weight: number;
  /** In em, like CSS letter-spacing. */
  tracking: number;
  uppercase?: boolean;
}

/** Nothing on a slide is smaller than this. Text is shortened, never shrunk. */
export const MIN_FONT_SIZE = 20;

export const TYPE: Record<TypeRole, TypeStyle> = {
  stat: { size: 240, lineHeight: 1.0, font: "heading", weight: 700, tracking: -0.03 },
  display: { size: 104, lineHeight: 1.05, font: "heading", weight: 600, tracking: -0.02 },
  title: { size: 60, lineHeight: 1.15, font: "heading", weight: 600, tracking: -0.01 },
  heading: { size: 36, lineHeight: 1.2, font: "heading", weight: 600, tracking: 0 },
  body: { size: 28, lineHeight: 1.4, font: "body", weight: 400, tracking: 0 },
  label: { size: 22, lineHeight: 1.3, font: "body", weight: 600, tracking: 0.06, uppercase: true },
  caption: { size: 20, lineHeight: 1.3, font: "body", weight: 400, tracking: 0 },
};

/** Line height in px for a type role. */
export function lineHeightPx(role: TypeRole): number {
  return Math.round(TYPE[role].size * TYPE[role].lineHeight);
}

// ---------------------------------------------------------------------------
// Colour roles and style families
// ---------------------------------------------------------------------------

/** Layouts refer to these roles, never to hex values. */
export type ColorRole = "background" | "surface" | "text" | "muted" | "primary" | "accent" | "rule";

export interface FontSpec {
  /** Name as used on the web (Google Fonts) and written into the PPTX. */
  family: string;
  /** Font PowerPoint should use when `family` isn't installed. */
  fallback: string;
  /** CSS fallback stack for the editor. */
  css: string;
}

export interface StyleTokens {
  name: string;
  /** Dark backgrounds need a few layout tweaks (e.g. chart gridlines). */
  dark: boolean;
  colors: Record<ColorRole, Hex>;
  /** Max 2 fonts per deck: heading + body. */
  fonts: { heading: FontSpec; body: FontSpec };
  /** Corner radius for cards and image frames. */
  radius: number;
  /** Thickness of rules and dividers. */
  ruleWidth: number;
  /** Colours for chart series, in order. First is the main series. */
  chart: Hex[];
}

const INTER: FontSpec = {
  family: "Inter",
  fallback: "Arial",
  css: '"Inter", Arial, Helvetica, sans-serif',
};

export const STYLE_FAMILIES: Record<StyleFamily, StyleTokens> = {
  // White, deep blue, one warm accent. Very restrained.
  consulting: {
    name: "Consulting",
    dark: false,
    colors: {
      background: "#FFFFFF",
      surface: "#F3F5F9",
      text: "#0E1B2E",
      muted: "#56637A",
      primary: "#0B3D91",
      accent: "#B04F1C",
      rule: "#D6DCE6",
    },
    fonts: { heading: INTER, body: INTER },
    radius: 0,
    ruleWidth: 2,
    chart: ["#0B3D91", "#5B7BB8", "#B04F1C", "#8A8178", "#2E7D6B"],
  },

  // Dark background, serif headlines, gold and sage accents.
  editorial_dark: {
    name: "Editorial dark",
    dark: true,
    colors: {
      background: "#14161A",
      surface: "#1F2228",
      text: "#F2EEE6",
      muted: "#A9A397",
      primary: "#D4AF63",
      accent: "#93AE8E",
      rule: "#3A3E46",
    },
    fonts: {
      heading: {
        family: "Playfair Display",
        fallback: "Georgia",
        css: '"Playfair Display", Georgia, "Times New Roman", serif',
      },
      body: INTER,
    },
    radius: 8,
    ruleWidth: 1,
    chart: ["#D4AF63", "#93AE8E", "#7E8796", "#C9846A", "#A99BC4"],
  },

  // Black on white, one Swiss red, heavy rules, no rounding: the grid does the work.
  minimal_swiss: {
    name: "Minimal Swiss",
    dark: false,
    colors: {
      background: "#FFFFFF",
      surface: "#F2F2F2",
      text: "#000000",
      muted: "#545454",
      primary: "#000000",
      accent: "#D10A11",
      rule: "#000000",
    },
    fonts: { heading: INTER, body: INTER },
    radius: 0,
    ruleWidth: 4,
    chart: ["#000000", "#D10A11", "#6B6B6B", "#858585", "#3A3A3A"],
  },

  // Saturated violet blocks with a hot orange accent and soft corners.
  bold_startup: {
    name: "Bold startup",
    dark: false,
    colors: {
      background: "#FFFFFF",
      surface: "#EFEAFF",
      text: "#15103A",
      muted: "#57517A",
      primary: "#5426E0",
      accent: "#B03A0A",
      rule: "#D9D0FB",
    },
    fonts: { heading: INTER, body: INTER },
    radius: 16,
    ruleWidth: 2,
    chart: ["#5426E0", "#B03A0A", "#0F8A63", "#8C7BE0", "#15103A"],
  },
};

// ---------------------------------------------------------------------------
// Brand kits (PLAN.md Phase 5): a user's colours and heading font on top of a
// style family. Layouts and exporters take a Look (a family, or a family plus
// a brand) and read everything through getStyle, so a brand applies everywhere.
// ---------------------------------------------------------------------------

const PLAYFAIR: FontSpec = {
  family: "Playfair Display",
  fallback: "Georgia",
  css: '"Playfair Display", Georgia, "Times New Roman", serif',
};

/** Heading fonts a brand can pick: self-hosted, with metrics for the fit check. */
export const HEADING_FONTS = { Inter: INTER, "Playfair Display": PLAYFAIR } as const;
export type HeadingFont = keyof typeof HEADING_FONTS;

export interface BrandLogo {
  /** Where the browser loads it (signed or app URL); exports embed the bytes instead. */
  url: string;
  width: number;
  height: number;
}

export interface Brand {
  primary?: Hex;
  accent?: Hex;
  headingFont?: HeadingFont;
  logo?: BrandLogo;
}

export type Look = StyleFamily | { family: StyleFamily; brand: Brand };

/** Slides that show the brand logo, top right inside the margins. */
export const LOGO_SLIDES: string[] = ["title", "closing_ask"];
export const LOGO_MAX = { w: 320, h: 64 } as const;

/** Where the logo goes: fitted into LOGO_MAX, right-aligned to the content edge. */
export function logoBox(logo: { width: number; height: number }): { x: number; y: number; w: number; h: number } {
  const scale = Math.min(LOGO_MAX.w / logo.width, LOGO_MAX.h / logo.height);
  const w = Math.round(logo.width * scale);
  const h = Math.round(logo.height * scale);
  return { x: CONTENT.x + CONTENT.width - w, y: CONTENT.y, w, h };
}

export const familyOf = (look: Look): StyleFamily => (typeof look === "string" ? look : look.family);
export const brandOf = (look: Look): Brand | undefined => (typeof look === "string" ? undefined : look.brand);

/** Mix a colour toward black or white by `t` (0–1). */
function mix(hex: Hex, toward: "black" | "white", t: number): Hex {
  const target = toward === "black" ? 0 : 255;
  const [r, g, b] = hexToRgb(hex).map((c) => Math.round(c + (target - c) * t));
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("").toUpperCase()}` as Hex;
}

/**
 * The closest colour to `hex` that is readable as text on every background in
 * `on` (WCAG AA 4.5:1): darkened on light families, lightened on dark ones.
 */
export function readableOn(hex: Hex, on: Hex[], dark: boolean): Hex {
  for (let t = 0; t <= 1.0001; t += 0.04) {
    const c = mix(hex, dark ? "white" : "black", Math.min(1, t));
    if (on.every((bg) => contrastRatio(c, bg) >= 4.5)) return c;
  }
  return dark ? "#FFFFFF" : "#000000";
}

const lookCache = new Map<string, StyleTokens>();

/** Tokens for a family, with a brand's colours and heading font applied (kept readable). */
export function getStyle(look: Look): StyleTokens {
  if (typeof look === "string") return STYLE_FAMILIES[look];
  const key = JSON.stringify([look.family, look.brand.primary, look.brand.accent, look.brand.headingFont]);
  const hit = lookCache.get(key);
  if (hit) return hit;
  const base = STYLE_FAMILIES[look.family];
  const { background, surface } = base.colors;
  // Primary carries text and sits under background-coloured text (section divider).
  const primary = look.brand.primary ? readableOn(look.brand.primary, [background, surface], base.dark) : base.colors.primary;
  const accent = look.brand.accent ? readableOn(look.brand.accent, [background, surface], base.dark) : base.colors.accent;
  const tokens: StyleTokens = {
    ...base,
    name: `${base.name} (brand)`,
    colors: { ...base.colors, primary, accent },
    fonts: { ...base.fonts, heading: look.brand.headingFont ? HEADING_FONTS[look.brand.headingFont] : base.fonts.heading },
    chart: [primary, accent, ...base.chart.filter((c) => c !== base.colors.primary && c !== base.colors.accent)].slice(0, base.chart.length),
  };
  lookCache.set(key, tokens);
  return tokens;
}

/**
 * CSS custom properties for a family, for the slide root element:
 * `--slide-color-text`, `--slide-font-heading`, `--slide-chart-0`, … Layouts style with these.
 */
export function styleVars(look: Look): Record<`--slide-${string}`, string> {
  const s = getStyle(look);
  const vars: Record<`--slide-${string}`, string> = {
    "--slide-font-heading": s.fonts.heading.css,
    "--slide-font-body": s.fonts.body.css,
    "--slide-radius": `${s.radius}px`,
    "--slide-rule-width": `${s.ruleWidth}px`,
  };
  for (const [role, hex] of Object.entries(s.colors)) vars[`--slide-color-${role}`] = hex;
  s.chart.forEach((hex, i) => (vars[`--slide-chart-${i}`] = hex));
  return vars;
}
