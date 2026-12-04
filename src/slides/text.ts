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
    margin: 0,
  };
}

export function colorVar(role: ColorRole): string {
  return `var(--slide-color-${role})`;
}
