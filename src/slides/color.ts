/** Colour helpers shared by tokens, the quality check and the PPTX exporter. */

export type Hex = `#${string}`;

const HEX = /^#[0-9a-f]{6}$/i;

export function isHex(value: string): value is Hex {
  return HEX.test(value);
}

export function hexToRgb(hex: Hex): [number, number, number] {
  if (!isHex(hex)) throw new Error(`Not a 6-digit hex colour: ${hex}`);
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** PptxGenJS wants colours without the leading '#'. */
export function pptxColor(hex: Hex): string {
  return hex.slice(1).toUpperCase();
}

/** WCAG 2.x relative luminance. */
export function luminance(hex: Hex): number {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1 to 21. */
export function contrastRatio(a: Hex, b: Hex): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** WCAG AA: 4.5 for normal text, 3 for large text (≥ 24px, or ≥ 18.66px bold). */
export const AA_NORMAL = 4.5;
export const AA_LARGE = 3;
