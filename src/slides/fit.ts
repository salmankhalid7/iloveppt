import { resolveVariant } from "./layoutSelect";
import { averageCharWidth, styleFor, wrap, type TextStyle } from "./measure";
import type { Slide, StyleFamily } from "./schema";
import { keepHyphens } from "./text";
import { columns, CONTENT, GRID, space, TYPE, type TypeRole } from "./tokens";

/**
 * Text-fit detection (PLAN.md §6.5): how many lines each text field takes in
 * its layout, measured with the real fonts, against how many lines the layout
 * has room for. Widths mirror the layout components; if a layout changes, its
 * entry here changes with it (the overflow tests render both).
 */

export interface FieldSpec {
  /** Path into the slide, e.g. ["points", 1, "body"]. */
  path: (string | number)[];
  text: string;
  style: TextStyle;
  width: number;
  maxLines: number;
  /** False for text combined from several fields (e.g. presenter · date): report it, don't rewrite it. */
  editable: boolean;
}

export interface Overflow extends FieldSpec {
  lines: number;
  wordTooWide: boolean;
  /** Roughly how many characters fit, for shortening instructions. */
  maxChars: number;
}

const C = (start: number, span: number) => columns(start, span).width;
const ACTION_TITLE = { role: "title" as const, width: C(1, 10), maxLines: 2 };

export function fieldsFor(slide: Slide, family: StyleFamily): FieldSpec[] {
  const out: FieldSpec[] = [];
  const add = (
    path: (string | number)[],
    text: string | undefined,
    role: TypeRole,
    width: number,
    maxLines: number,
    weight?: number,
    editable = true,
  ) => {
    if (text) out.push({ path, text, style: styleFor(role, family, weight), width, maxLines, editable });
  };
  const actionTitle = () => add(["title"], keepHyphens(slide.title ?? ""), ACTION_TITLE.role, ACTION_TITLE.width, ACTION_TITLE.maxLines);
  const source = () => {
    if ("source" in slide && slide.source) add(["source"], `Source: ${slide.source}`, "caption", CONTENT.width, 1);
  };

  switch (slide.type) {
    case "title":
      add(["title"], keepHyphens(slide.title), "display", C(1, 9), 3);
      add(["subtitle"], slide.subtitle, "heading", C(1, 9), 2);
      add(["presenter"], [slide.presenter, slide.date].filter(Boolean).join("  ·  "), "label", CONTENT.width, 1, undefined, false);
      break;
    case "section_divider":
      add(["kicker"], slide.kicker, "label", C(1, 9), 1);
      add(["title"], keepHyphens(slide.title), "display", C(1, 9), 2);
      break;
    case "statement":
      add(["title"], keepHyphens(slide.title), "display", C(1, 10), 3);
      add(["support"], slide.support, "heading", C(1, 8), 2);
      source();
      break;
    case "big_stat": {
      actionTitle();
      const side = resolveVariant(slide) === "side";
      const statWidth = side ? C(1, 6) : CONTENT.width;
      add(["stat", "value"], slide.stat.value, "stat", statWidth, 1);
      add(["stat", "label"], slide.stat.label, "heading", statWidth, 2);
      const pts = slide.points ?? [];
      const pointWidth = side ? C(7, 6) : (CONTENT.width - (pts.length - 1) * GRID.gutter) / Math.max(1, pts.length);
      pts.forEach((p, i) => add(["points", i], p, "body", pointWidth, 3));
      source();
      break;
    }
    case "three_points": {
      actionTitle();
      const rows = resolveVariant(slide) === "rows";
      slide.points.forEach((p, i) => {
        add(["points", i, "heading"], p.heading, "heading", C(1, 4), 2);
        // Rows: 7 columns wide and 3 lines fit (three rows share the height), so
        // rows hold more text per point than 4-line, 4-column cards.
        add(["points", i, "body"], p.body, "body", rows ? C(6, 7) : C(1, 4), rows ? 3 : 4);
      });
      source();
      break;
    }
    case "two_column_compare": {
      actionTitle();
      const inner = C(1, 6) - 2 * space(6); // panel padding
      const bullet = inner - space(1) - space(3); // marker + gap
      (["left", "right"] as const).forEach((side) => {
        add([side, "label"], slide[side].label, "heading", inner, 1);
        slide[side].points.forEach((p, i) => add([side, "points", i], p, "body", bullet, 2));
      });
      source();
      break;
    }
    case "timeline": {
      actionTitle();
      const n = slide.steps.length;
      const w = (CONTENT.width - (n - 1) * GRID.gutter) / n;
      slide.steps.forEach((s, i) => {
        add(["steps", i, "label"], s.label, "label", w, 1);
        add(["steps", i, "heading"], s.heading, "heading", w, 2);
        add(["steps", i, "body"], s.body, "body", w, 3);
      });
      source();
      break;
    }
    case "chart_takeaway":
      actionTitle();
      add(["takeaway"], slide.takeaway, "heading", C(9, 4), 6);
      source();
      break;
    case "quote": {
      if (slide.title) actionTitle();
      const large = resolveVariant(slide) === "large";
      add(["quote"], keepHyphens(slide.quote), large ? "display" : "title", C(1, 10), large ? 4 : 6, TYPE.heading.weight);
      add(["attribution", "name"], slide.attribution.name, "heading", C(1, 10) - space(5), 1);
      add(["attribution", "role"], slide.attribution.role, "body", C(1, 10) - space(5), 1);
      source();
      break;
    }
    case "closing_ask":
      add(["title"], keepHyphens(slide.title), "display", C(1, 10), 3);
      (slide.points ?? []).forEach((p, i) => add(["points", i], p, "body", C(1, 4), 3));
      add(["contact"], slide.contact, "heading", CONTENT.width, 1);
      break;
  }
  return out;
}

/** Fields that need more lines than their layout gives them. */
export function findOverflows(slide: Slide, family: StyleFamily): Overflow[] {
  return fieldsFor(slide, family).flatMap((f) => {
    const { lines, wordTooWide } = wrap(f.text, f.style, f.width);
    if (lines.length <= f.maxLines && !wordTooWide) return [];
    const perLine = f.width / averageCharWidth(f.text, f.style);
    return [{ ...f, lines: lines.length, wordTooWide, maxChars: Math.max(1, Math.floor(perLine * f.maxLines * 0.95)) }];
  });
}

export const pathKey = (path: (string | number)[]) => path.join(".");
