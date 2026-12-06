import type { z } from "zod";
import { styleFor, wrap, type TextStyle } from "@/slides/measure";
import type { ChartSchema } from "@/slides/schema";
import { keepHyphens } from "@/slides/text";
import { CONTENT, TYPE, type ColorRole, type Look, type TypeRole } from "@/slides/tokens";

/**
 * A slide as positioned boxes in canvas px (1920×1080), produced by the layout
 * exporters in layouts.ts and written to PowerPoint by write.ts. Keeping this
 * step separate makes the geometry testable without PowerPoint.
 */

export type Paint = ColorRole | { chart: number };

export interface TextShape {
  kind: "text";
  x: number;
  y: number;
  w: number;
  h: number;
  /** One paragraph per entry; bullets become bulleted paragraphs in one box. */
  paragraphs: string[];
  style: TextStyle;
  /** Line height in px (size × lineHeight), written as "Exactly" line spacing. */
  lineHeight: number;
  color: Paint;
  align: "left" | "center" | "right";
  bullet?: { color: Paint };
  /** Space between paragraphs, px. */
  paraGap?: number;
  /** For tests: which slide field this box shows. */
  field?: string;
}

export interface RectShape {
  kind: "rect" | "ellipse";
  x: number;
  y: number;
  w: number;
  h: number;
  fill: Paint;
  radius?: number;
}

export interface ChartShape {
  kind: "chart";
  x: number;
  y: number;
  w: number;
  h: number;
  chart: z.infer<typeof ChartSchema>;
}

export interface ImageShape {
  kind: "image";
  x: number;
  y: number;
  w: number;
  h: number;
  /** A data: URI (exports embed the bytes; no network access while writing). */
  data: string;
}

export type Shape = TextShape | RectShape | ChartShape | ImageShape;

export interface Scene {
  background: Paint;
  shapes: Shape[];
  notes?: string;
}

/** Line height in px for a type role (CSS: size × line-height). */
export const lh = (role: TypeRole) => TYPE[role].size * TYPE[role].lineHeight;

/** Height in px of `text` set in `role` at `width`, using real font metrics. */
export function textHeight(text: string, style: TextStyle, width: number, lineHeight: number): number {
  return wrap(text, style, width).lines.length * lineHeight;
}

/** A text box sized to its content (top-aligned, zero insets). */
export function textBox(
  family: Look,
  role: TypeRole,
  text: string,
  x: number,
  y: number,
  w: number,
  opts: { color?: Paint; weight?: number; align?: TextShape["align"]; hyphens?: boolean; field?: string; size?: number; lineHeight?: number } = {},
): TextShape {
  const base = styleFor(role, family, opts.weight);
  const style = opts.size ? { ...base, size: opts.size } : base;
  const lineHeight = opts.lineHeight ?? style.size * TYPE[role].lineHeight;
  const shown = opts.hyphens ? keepHyphens(text) : text;
  return {
    kind: "text",
    x,
    y,
    w,
    h: textHeight(shown, style, w, lineHeight),
    paragraphs: [shown],
    style,
    lineHeight,
    color: opts.color ?? "text",
    align: opts.align ?? "left",
    field: opts.field,
  };
}

/** Something stacked in a flex column: its height and how to place it at a y. */
export interface Block {
  h: number;
  place: (y: number) => Shape[];
  /** CSS margin-top / margin-bottom: auto. */
  autoTop?: boolean;
  autoBottom?: boolean;
  /** Fixed gap above this block (CSS gap or margin-top), px. */
  gapBefore?: number;
}

/**
 * Lay blocks out like a CSS flex column of fixed height: auto margins share
 * the free space equally (as the browser does), fixed gaps stay fixed.
 */
export function stack(blocks: Block[], top: number = CONTENT.y, height: number = CONTENT.height): Shape[] {
  const fixed = blocks.reduce((sum, b) => sum + b.h + (b.gapBefore ?? 0), 0);
  const autos = blocks.reduce((n, b) => n + (b.autoTop ? 1 : 0) + (b.autoBottom ? 1 : 0), 0);
  const each = autos ? Math.max(0, (height - fixed) / autos) : 0;
  const out: Shape[] = [];
  let y = top;
  for (const b of blocks) {
    y += (b.gapBefore ?? 0) + (b.autoTop ? each : 0);
    out.push(...b.place(y));
    y += b.h + (b.autoBottom ? each : 0);
  }
  return out;
}

/** Shapes placed relative to (0,0), moved to (dx, dy). */
export function shift(shapes: Shape[], dx: number, dy: number): Shape[] {
  return shapes.map((s) => ({ ...s, x: s.x + dx, y: s.y + dy }));
}
