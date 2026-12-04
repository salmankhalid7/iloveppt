import type { CSSProperties } from "react";
import { TYPE, type ColorRole, type TypeRole } from "./tokens";

/** CSS for a type-scale role. Fonts and colours come from the slide's CSS variables. */
export function typeStyle(role: TypeRole, color: ColorRole = "text"): CSSProperties {
  const t = TYPE[role];
  return {
    fontFamily: `var(--slide-font-${t.font})`,
    fontSize: t.size,
    lineHeight: t.lineHeight,
    fontWeight: t.weight,
    letterSpacing: t.tracking ? `${t.tracking}em` : undefined,
    textTransform: t.uppercase ? "uppercase" : undefined,
    color: colorVar(color),
    // Serif fonts like Playfair default to old-style figures; numbers in slides
    // must sit on the baseline so stats and labels never collide.
    fontVariantNumeric: "lining-nums",
    margin: 0,
  };
}

export function colorVar(role: ColorRole): string {
  return `var(--slide-color-${role})`;
}

/**
 * Keep hyphenated words ("self-serve", "sign-ups") on one line in headings by
 * swapping hyphens between letters for U+2011 NON-BREAKING HYPHEN. The PPTX
 * exporter applies the same function so line breaks match.
 */
export function keepHyphens(text: string): string {
  return text.replace(/(?<=\p{L})-(?=\p{L})/gu, "\u2011");
}
