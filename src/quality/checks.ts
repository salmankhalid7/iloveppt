import { verifySlide } from "@/ai/grounding";
import type { Sentence } from "@/ai/sentences";
import { editablePaths, getField, limitFor, normalizeText, pathKey } from "@/editor/fields";
import { sceneFor } from "@/export/pptx/layouts";
import type { Paint, Shape, TextShape } from "@/export/pptx/scene";
import { contrastRatio, type Hex } from "@/slides/color";
import { findOverflows } from "@/slides/fit";
import { layoutKey } from "@/slides/layoutSelect";
import type { Slide } from "@/slides/schema";
import { CONTENT, getStyle, TYPE, type Look } from "@/slides/tokens";

/**
 * Quality check, the code half (PLAN.md §7 quality-check list). Pure and
 * deterministic: geometry comes from the same scene the PPTX exporter
 * writes, text fit from the real font metrics.
 */

export const ISSUE_KINDS = [
  "overflow",
  "overlap",
  "out_of_bounds",
  "contrast",
  "font_size",
  "duplicate",
  "unverified_number",
  "layout_repeat",
  // From the vision check (src/quality/vision.ts).
  "no_focal_point",
  "crowded",
  "misaligned",
  "off_topic",
] as const;
export type IssueKind = (typeof ISSUE_KINDS)[number];

export interface Issue {
  slideId: string;
  kind: IssueKind;
  /** Field path key ("points.1.body") when the issue is about one piece of text. */
  path?: string;
  message: string;
  /** "error": the slide is broken (text cut off, unreadable). "warning": worth a look. */
  severity: "error" | "warning";
}

const MIN_FONT = Math.min(...Object.values(TYPE).map((t) => t.size));
/** WCAG "large text": 24px, or 18.66px bold. */
const isLarge = (t: TextShape) => t.style.size >= 24 || (t.style.size >= 18.66 && t.style.weight >= 700);

function colorOf(paint: Paint, look: Look): Hex {
  const s = getStyle(look);
  return typeof paint === "string" ? s.colors[paint] : s.chart[paint.chart % s.chart.length];
}

/** The fill under a point: the last filled rect drawn before `index` that covers it, else the slide background. */
function backgroundAt(shapes: Shape[], index: number, x: number, y: number, look: Look, base: Paint): Hex {
  for (let i = index - 1; i >= 0; i--) {
    const s = shapes[i];
    if ((s.kind === "rect" || s.kind === "ellipse") && x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) return colorOf(s.fill, look);
  }
  return colorOf(base, look);
}

const intersects = (a: Shape, b: Shape) => a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;

function label(slide: Slide, key?: string): string {
  if (!key) return "Text";
  const path = key.split(".").map((p) => (/^\d+$/.test(p) ? Number(p) : p));
  return limitFor(slide.type, path)?.label ?? "Text";
}

export function checkSlide(slide: Slide, look: Look): Issue[] {
  const issues: Issue[] = [];
  const add = (i: Omit<Issue, "slideId">) => issues.push({ slideId: slide.id, ...i });

  for (const o of findOverflows(slide, look)) {
    add({
      kind: "overflow",
      path: pathKey(o.path),
      severity: "error",
      message: o.wordTooWide ? `${label(slide, pathKey(o.path))} has a word too long for its box.` : `${label(slide, pathKey(o.path))} needs ${o.lines} lines; there's room for ${o.maxLines}.`,
    });
  }

  const scene = sceneFor(slide, look);
  const texts = scene.shapes.map((s, i) => ({ s, i })).filter((x): x is { s: TextShape; i: number } => x.s.kind === "text" && x.s.paragraphs.join("").trim() !== "");
  const bottom = CONTENT.y + CONTENT.height;
  for (const { s } of texts) {
    if (s.y + s.h > bottom + 1 || s.y < CONTENT.y - 1) {
      add({ kind: "out_of_bounds", path: s.field, severity: "error", message: `${label(slide, s.field)} runs past the slide's margins.` });
    }
    if (s.style.size < MIN_FONT) {
      add({ kind: "font_size", path: s.field, severity: "error", message: `${label(slide, s.field)} is set below ${MIN_FONT}px.` });
    }
  }
  for (let a = 0; a < texts.length; a++) {
    for (let b = a + 1; b < texts.length; b++) {
      if (intersects(texts[a].s, texts[b].s)) {
        add({ kind: "overlap", path: texts[b].s.field, severity: "error", message: `${label(slide, texts[a].s.field)} and ${label(slide, texts[b].s.field).toLowerCase()} overlap.` });
      }
    }
  }
  for (const { s, i } of texts) {
    const bg = backgroundAt(scene.shapes, i, s.x + 2, s.y + Math.min(s.h, s.lineHeight) / 2, look, scene.background);
    const ratio = contrastRatio(colorOf(s.color, look), bg);
    const need = isLarge(s) ? 3 : 4.5;
    if (ratio < need) {
      add({ kind: "contrast", path: s.field, severity: "error", message: `${label(slide, s.field)} is hard to read (contrast ${ratio.toFixed(1)}:1, needs ${need}:1).` });
    }
  }
  return issues;
}

/** Sentences (4+ words) that appear on more than one slide. */
function duplicates(slides: Slide[]): Issue[] {
  const seen = new Map<string, { slideId: string; path: string }>();
  const issues: Issue[] = [];
  for (const slide of slides) {
    for (const path of editablePaths(slide)) {
      const text = normalizeText(String(getField(slide, path))).toLowerCase().replace(/[.!?]+$/, "");
      if (text.split(" ").length < 4) continue;
      const first = seen.get(text);
      if (first && first.slideId !== slide.id) {
        const n = slides.findIndex((s) => s.id === first.slideId) + 1;
        issues.push({ slideId: slide.id, kind: "duplicate", path: pathKey(path), severity: "warning", message: `${label(slide, pathKey(path))} repeats text from slide ${n}.` });
      } else if (!first) seen.set(text, { slideId: slide.id, path: pathKey(path) });
    }
  }
  return issues;
}

/** Three or more slides in a row with the same layout. */
function repeats(slides: Slide[]): Issue[] {
  const issues: Issue[] = [];
  let run = 1;
  for (let i = 1; i < slides.length; i++) {
    run = layoutKey(slides[i]) === layoutKey(slides[i - 1]) ? run + 1 : 1;
    if (run >= 3) issues.push({ slideId: slides[i].id, kind: "layout_repeat", severity: "warning", message: `The ${run}th slide in a row with the same layout.` });
  }
  return issues;
}

/** All code checks for a deck, in slide order. */
export function checkDeck(slides: Slide[], look: Look, sentences: Sentence[] | null = null): Issue[] {
  const issues = [...slides.flatMap((s) => checkSlide(s, look)), ...duplicates(slides), ...repeats(slides)];
  if (sentences) {
    for (const slide of slides) {
      const v = verifySlide(slide, sentences);
      for (const n of v.unverified) {
        issues.push({ slideId: slide.id, kind: "unverified_number", severity: "warning", message: `${n.display} isn't in the sentences this slide cites.` });
      }
    }
  }
  const order = new Map(slides.map((s, i) => [s.id, i]));
  return issues.sort((a, b) => order.get(a.slideId)! - order.get(b.slideId)!);
}
