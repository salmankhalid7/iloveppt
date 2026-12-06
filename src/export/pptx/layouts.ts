import { AGENDA_COLS } from "@/slides/layouts/AgendaLayout";
import { CHART_BOX } from "@/slides/layouts/ChartTakeawayLayout";
import { MARKET_CIRCLES, MARKET_TEXT } from "@/slides/layouts/MarketSizeLayout";
import { PLAN_PAD, planWidth } from "@/slides/layouts/PricingTiersLayout";
import { PROBLEM_SOLUTION_WIDTH } from "@/slides/layouts/ProblemSolutionLayout";
import { STEP_PAD, stepWidth } from "@/slides/layouts/ProcessStepsLayout";
import { variantOf } from "@/slides/layoutSelect";
import { baselineOffset, styleFor } from "@/slides/measure";
import type { Slide, SlideOfType } from "@/slides/schema";
import { brandOf, CANVAS, columns, CONTENT, getStyle, GRID, lineHeightPx, LOGO_SLIDES, logoBox, space, TYPE, type Look } from "@/slides/tokens";
import { lh, stack, textBox, textHeight, type Block, type Paint, type RectShape, type Scene, type Shape, type TextShape } from "./scene";

/**
 * One exporter per layout (PLAN.md §8). Each mirrors its React layout in
 * src/slides/layouts/ using the same tokens, grid spans, variants and gaps, so
 * the PowerPoint file lands where the editor shows things. When a layout
 * component changes, change its exporter here too (the fidelity test catches
 * drift).
 */

const C = (start: number, span: number) => columns(start, span);
const C10 = C(1, 10);
const ACCENT_BAR = { w: space(10), h: space(1) };

const rect = (x: number, y: number, w: number, h: number, fill: Paint, radius?: number): RectShape => ({
  kind: "rect",
  x,
  y,
  w,
  h,
  fill,
  radius,
});
const fullBleed = (fill: Paint): RectShape => rect(0, 0, CANVAS.width, CANVAS.height, fill);
const ruleWidth = (f: Look) => getStyle(f).ruleWidth;

function actionTitle(f: Look, title: string | undefined): Block[] {
  if (!title) return [];
  const t = textBox(f, "title", title, CONTENT.x, 0, C10.width, { hyphens: true, field: "title" });
  return [{ h: t.h, place: (y) => [{ ...t, y }] }];
}

/** "Source: …" pinned to the bottom (margin-top: auto, padding-top 24). */
function sourceLine(f: Look, source: string | undefined): Block[] {
  if (!source) return [];
  const t = textBox(f, "caption", `Source: ${source}`, CONTENT.x, 0, CONTENT.width, { color: "muted", field: "source" });
  return [{ h: space(3) + t.h, autoTop: true, place: (y) => [{ ...t, y: y + space(3) }] }];
}

/** A vertical group of pieces with fixed gaps, as one block. */
function group(pieces: { h: number; place: (y: number) => Shape[]; gapBefore?: number }[], extra: Partial<Block> = {}): Block {
  const h = pieces.reduce((sum, p) => sum + p.h + (p.gapBefore ?? 0), 0);
  return {
    h,
    ...extra,
    place: (y) => {
      const out: Shape[] = [];
      let cur = y;
      for (const p of pieces) {
        cur += p.gapBefore ?? 0;
        out.push(...p.place(cur));
        cur += p.h;
      }
      return out;
    },
  };
}

const piece = (shape: Shape, gapBefore = 0) => ({ h: shape.h, gapBefore, place: (y: number) => [{ ...shape, y } as Shape] });
const bar = (x: number, fill: Paint, gapBefore = 0) => piece(rect(x, 0, ACCENT_BAR.w, ACCENT_BAR.h, fill), gapBefore);

// ---------------------------------------------------------------------------

function title(s: SlideOfType<"title">, f: Look): Shape[] {
  const w = C(1, 9).width;
  const main = group(
    [
      bar(CONTENT.x, "primary"),
      piece(textBox(f, "display", s.title, CONTENT.x, 0, w, { hyphens: true, field: "title" }), space(5)),
      ...(s.subtitle ? [piece(textBox(f, "heading", s.subtitle, CONTENT.x, 0, w, { color: "muted", field: "subtitle" }), space(5))] : []),
    ],
    { autoTop: true },
  );
  const meta = [s.presenter, s.date].filter(Boolean).join("  ·  ");
  const label = textBox(f, "label", meta, CONTENT.x, 0, CONTENT.width, { color: "muted", field: "presenter" });
  const footer = group(
    [
      piece(rect(CONTENT.x, 0, CONTENT.width, ruleWidth(f), "rule")),
      { h: Math.max(lineHeightPx("label"), label.h), gapBefore: space(3), place: (y: number) => (meta ? [{ ...label, y }] : []) },
    ],
    { gapBefore: space(15) },
  );
  return stack([main, footer]);
}

function sectionDivider(s: SlideOfType<"section_divider">, f: Look): Shape[] {
  const w = C(1, 9).width;
  const body = group(
    [
      ...(s.kicker ? [piece(textBox(f, "label", s.kicker, CONTENT.x, 0, w, { color: "background", field: "kicker" }))] : []),
      bar(CONTENT.x, "background", s.kicker ? space(4) : 0),
      piece(textBox(f, "display", s.title, CONTENT.x, 0, w, { color: "background", hyphens: true, field: "title" }), space(4)),
    ],
    { autoTop: true, autoBottom: true },
  );
  return [fullBleed("primary"), ...stack([body])];
}

function statement(s: SlideOfType<"statement">, f: Look): Shape[] {
  const emphasis = variantOf(s) === "emphasis";
  const body = group(
    [
      bar(CONTENT.x, emphasis ? "primary" : "accent"),
      piece(textBox(f, "display", s.title, CONTENT.x, 0, C10.width, { color: emphasis ? "primary" : "text", hyphens: true, field: "title" }), space(5)),
      ...(s.support ? [piece(textBox(f, "heading", s.support, CONTENT.x, 0, C(1, 8).width, { color: "muted", field: "support" }), space(5))] : []),
    ],
    { autoTop: true, autoBottom: true },
  );
  return [...(emphasis ? [fullBleed("surface")] : []), ...stack([body, ...sourceLine(f, s.source)])];
}

function bigStat(s: SlideOfType<"big_stat">, f: Look): Shape[] {
  const points = s.points ?? [];
  const side = variantOf(s) === "side";
  const statW = side ? C(1, 6).width : CONTENT.width;

  const stat = textBox(f, "stat", s.stat.value, CONTENT.x, 0, statW, { color: "primary", field: "stat.value" });
  const label = textBox(f, "heading", s.stat.label, CONTENT.x, 0, statW, { color: "muted", field: "stat.label" });
  const statH = stat.h + space(3) + label.h;
  const statShapes = (y: number): Shape[] => [{ ...stat, y }, { ...label, y: y + stat.h + space(3) }];

  // Each point: a rule (accent on the first), 24px gap, then body text.
  const pointShapes = (x: number, w: number, i: number, p: string) => {
    const t = textBox(f, "body", p, x, 0, w, { field: `points.${i}` });
    return { h: ruleWidth(f) + space(3) + t.h, place: (y: number): Shape[] => [rect(x, y, w, ruleWidth(f), i === 0 ? "accent" : "rule"), { ...t, y: y + ruleWidth(f) + space(3) }] };
  };

  let row: Block;
  if (side) {
    const px = C(7, 6);
    const items = points.map((p, i) => pointShapes(px.x, px.width, i, p));
    const pointsH = items.reduce((sum, it, i) => sum + it.h + (i ? space(3) : 0), 0);
    const h = Math.max(statH, pointsH);
    row = {
      h,
      autoTop: true,
      autoBottom: true,
      // align-items: flex-end
      place: (y) => {
        const out = statShapes(y + h - statH);
        let py = y + h - pointsH;
        items.forEach((it, i) => {
          py += i ? space(3) : 0;
          out.push(...it.place(py));
          py += it.h;
        });
        return out;
      },
    };
  } else {
    const n = Math.max(1, points.length);
    const w = (CONTENT.width - (n - 1) * GRID.gutter) / n;
    const items = points.map((p, i) => pointShapes(CONTENT.x + i * (w + GRID.gutter), w, i, p));
    const pointsH = items.length ? Math.max(...items.map((it) => it.h)) : 0;
    const h = statH + (items.length ? space(6) + pointsH : 0);
    row = {
      h,
      autoTop: true,
      autoBottom: true,
      place: (y) => [...statShapes(y), ...items.flatMap((it) => it.place(y + statH + space(6)))],
    };
  }
  return stack([...actionTitle(f, s.title), row, ...sourceLine(f, s.source)]);
}

function threePoints(s: SlideOfType<"three_points">, f: Look): Shape[] {
  const number = (i: number) => String(i + 1).padStart(2, "0");
  let body: Block;

  if (variantOf(s) === "rows") {
    const ROW = { n: C(1, 1), heading: C(2, 4), body: C(6, 7) };
    const rows = s.points.map((p, i) => {
      const parts = [
        { t: textBox(f, "label", number(i), ROW.n.x, 0, ROW.n.width, { color: "primary" }), role: "label" as const },
        { t: textBox(f, "heading", p.heading, ROW.heading.x, 0, ROW.heading.width, { field: `points.${i}.heading` }), role: "heading" as const },
        { t: textBox(f, "body", p.body, ROW.body.x, 0, ROW.body.width, { color: "muted", field: `points.${i}.body` }), role: "body" as const },
      ];
      // align-items: baseline — line the first baselines up.
      const base = parts.map((x) => baselineOffset(x.t.style, lh(x.role)));
      const top = Math.max(...base);
      const contentH = Math.max(...parts.map((x, k) => top - base[k] + x.t.h));
      const border = i === 0 ? space(1) : ruleWidth(f);
      return {
        h: border + space(5) * 2 + contentH,
        place: (y: number): Shape[] => [
          rect(CONTENT.x, y, CONTENT.width, border, i === 0 ? "primary" : "rule"),
          ...parts.map((x, k) => ({ ...x.t, y: y + border + space(5) + top - base[k] })),
        ],
      };
    });
    body = group(rows, { autoTop: true, autoBottom: true });
  } else {
    const spans = [C(1, 4), C(5, 4), C(9, 4)];
    const cols = s.points.map((p, i) => {
      const { x, width: w } = spans[i];
      return group([
        piece(rect(x, 0, w, space(1), i === 0 ? "primary" : "rule")),
        piece(textBox(f, "label", number(i), x, 0, w, { color: "primary" }), space(3)),
        piece(textBox(f, "heading", p.heading, x, 0, w, { field: `points.${i}.heading` }), space(3)),
        piece(textBox(f, "body", p.body, x, 0, w, { color: "muted", field: `points.${i}.body` }), space(3)),
      ]);
    });
    body = { h: Math.max(...cols.map((c) => c.h)), autoTop: true, autoBottom: true, place: (y) => cols.flatMap((c) => c.place(y)) };
  }
  return stack([...actionTitle(f, s.title), body, ...sourceLine(f, s.source)]);
}

/** Bullets as one text box of bulleted paragraphs (one box per idea). */
function bulletBox(f: Look, items: string[], x: number, w: number, marker: Paint, field: string): TextShape {
  const style = styleFor("body", f);
  const line = lh("body");
  const indent = space(1) + space(3); // marker + gap, as in BulletList
  const h = items.reduce((sum, t, i) => sum + textHeight(t, style, w - indent, line) + (i ? space(3) : 0), 0);
  return { kind: "text", x, y: 0, w, h, paragraphs: items, style, lineHeight: line, color: "text", align: "left", bullet: { color: marker }, paraGap: space(3), field };
}

function twoColumnCompare(s: SlideOfType<"two_column_compare">, f: Look): Shape[] {
  const half = C(1, 6).width;
  const pad = space(6);
  const inner = half - 2 * pad;
  const sides = (["left", "right"] as const).map((side, i) => {
    const emphasis = i === 1;
    const x = i === 0 ? CONTENT.x : C(7, 6).x;
    const label = textBox(f, "heading", s[side].label, x + pad, 0, inner, { color: emphasis ? "primary" : "muted", field: `${side}.label` });
    const bullets = bulletBox(f, s[side].points, x + pad, inner, emphasis ? "primary" : "muted", `${side}.points`);
    return { x, emphasis, label, bullets, h: space(1) + pad + label.h + space(4) + bullets.h + pad };
  });
  const h = Math.max(...sides.map((p) => p.h)); // align-items: stretch
  const row: Block = {
    h,
    autoTop: true,
    autoBottom: true,
    place: (y) =>
      sides.flatMap((p) => [
        ...(p.emphasis ? [rect(p.x, y, half, h, "surface", getStyle(f).radius)] : []),
        rect(p.x, y, half, space(1), p.emphasis ? "primary" : "rule"),
        { ...p.label, y: y + space(1) + pad },
        { ...p.bullets, y: y + space(1) + pad + p.label.h + space(4) },
      ]),
  };
  return stack([...actionTitle(f, s.title), row, ...sourceLine(f, s.source)]);
}

function timeline(s: SlideOfType<"timeline">, f: Look): Shape[] {
  const n = s.steps.length;
  const w = (CONTENT.width - (n - 1) * GRID.gutter) / n;
  const DOT = space(3);
  const last = n - 1;
  const steps = s.steps.map((step, i) => {
    const x = CONTENT.x + i * (w + GRID.gutter);
    const label = textBox(f, "label", step.label, x, 0, w, { color: i === last ? "accent" : "primary", field: `steps.${i}.label` });
    const heading = textBox(f, "heading", step.heading, x, 0, w, { field: `steps.${i}.heading` });
    const body = step.body ? textBox(f, "body", step.body, x, 0, w, { color: "muted", field: `steps.${i}.body` }) : null;
    const labelTop = DOT + space(2) + space(3);
    const h = labelTop + label.h + space(3) + heading.h + (body ? space(3) + body.h : 0);
    return {
      h,
      place: (y: number): Shape[] => [
        // Ring in the background colour, then the dot (box-shadow in CSS).
        { kind: "ellipse", x: x - space(1), y: y - space(1), w: DOT + space(2), h: DOT + space(2), fill: "background" },
        { kind: "ellipse", x, y, w: DOT, h: DOT, fill: i === last ? "accent" : "primary" },
        { ...label, y: y + labelTop },
        { ...heading, y: y + labelTop + label.h + space(3) },
        ...(body ? [{ ...body, y: y + labelTop + label.h + space(3) + heading.h + space(3) }] : []),
      ],
    };
  });
  const row: Block = {
    h: Math.max(...steps.map((st) => st.h)),
    autoTop: true,
    autoBottom: true,
    place: (y) => [
      rect(CONTENT.x + DOT / 2, y + DOT / 2 - ruleWidth(f) / 2, CONTENT.width - DOT / 2, ruleWidth(f), "rule"),
      ...steps.flatMap((st) => st.place(y)),
    ],
  };
  return stack([...actionTitle(f, s.title), row, ...sourceLine(f, s.source)]);
}


function chartTakeaway(s: SlideOfType<"chart_takeaway">, f: Look): Shape[] {
  const aside = C(9, 4);
  const take = textBox(f, "heading", s.takeaway, aside.x, 0, aside.width, { field: "takeaway" });
  const asideH = ACCENT_BAR.h + space(4) + take.h;
  const h = Math.max(CHART_BOX.height, asideH); // align-items: center
  const row: Block = {
    h,
    autoTop: true,
    autoBottom: true,
    place: (y) => [
      { kind: "chart", x: CONTENT.x, y: y + (h - CHART_BOX.height) / 2, w: CHART_BOX.width, h: CHART_BOX.height, chart: s.chart },
      rect(aside.x, y + (h - asideH) / 2, ACCENT_BAR.w, ACCENT_BAR.h, "accent"),
      { ...take, y: y + (h - asideH) / 2 + ACCENT_BAR.h + space(4) },
    ],
  };
  return stack([...actionTitle(f, s.title), row, ...sourceLine(f, s.source)]);
}

function quote(s: SlideOfType<"quote">, f: Look): Shape[] {
  const role = variantOf(s) === "large" ? "display" : "title";
  const markSize = TYPE.stat.size / 2;
  const mark = textBox(f, "display", "“", CONTENT.x, 0, C10.width, { color: "accent", size: markSize, lineHeight: markSize * 0.6 });
  const body = textBox(f, role, s.quote, CONTENT.x, 0, C10.width, { weight: TYPE.heading.weight, hyphens: true, field: "quote" });
  const capX = CONTENT.x + space(4);
  const capW = C10.width - space(4);
  const name = textBox(f, "heading", s.attribution.name, capX, 0, capW, { field: "attribution.name" });
  const role2 = s.attribution.role ? textBox(f, "body", s.attribution.role, capX, 0, capW, { color: "muted", field: "attribution.role" }) : null;
  const capH = name.h + (role2 ? space(1) + role2.h : 0);
  const caption = {
    h: capH,
    gapBefore: space(5),
    place: (y: number): Shape[] => [
      rect(CONTENT.x, y, space(1) / 2, capH, "accent"),
      { ...name, y },
      ...(role2 ? [{ ...role2, y: y + name.h + space(1) }] : []),
    ],
  };
  const figure = group(
    [{ h: space(8), place: (y: number) => [{ ...mark, y }] }, piece(body, space(5)), caption],
    { autoTop: true, autoBottom: true },
  );
  return stack([...actionTitle(f, s.title), figure, ...sourceLine(f, s.source)]);
}

function closingAsk(s: SlideOfType<"closing_ask">, f: Look): Shape[] {
  const head = group(
    [bar(CONTENT.x, "accent"), piece(textBox(f, "display", s.title, CONTENT.x, 0, C10.width, { hyphens: true, field: "title" }), space(5))],
    { autoTop: true },
  );
  const points = s.points ?? [];
  const blocks: Block[] = [head];
  if (points.length) {
    const items = points.map((p, i) => {
      const { x, width } = C(1 + i * 4, 4);
      const t = textBox(f, "body", p, x, 0, width, { field: `points.${i}` });
      return { h: ruleWidth(f) + space(3) + t.h, place: (y: number): Shape[] => [rect(x, y, width, ruleWidth(f), "rule"), { ...t, y: y + ruleWidth(f) + space(3) }] };
    });
    blocks.push({ h: Math.max(...items.map((it) => it.h)), gapBefore: space(10), place: (y) => items.flatMap((it) => it.place(y)) });
  }
  const contact = s.contact ? textBox(f, "heading", s.contact, CONTENT.x, 0, CONTENT.width, { color: "primary", field: "contact" }) : null;
  blocks.push(
    group(
      [
        piece(rect(CONTENT.x, 0, CONTENT.width, ruleWidth(f), "rule")),
        { h: Math.max(lineHeightPx("heading"), contact?.h ?? 0), gapBefore: space(3), place: (y: number) => (contact ? [{ ...contact, y }] : []) },
      ],
      { gapBefore: space(12) },
    ),
  );
  return stack(blocks);
}

function agenda(s: SlideOfType<"agenda">, f: Look): Shape[] {
  const number = (i: number) => String(i + 1).padStart(2, "0");
  const rows = s.items.map((item, i) => {
    const parts = [
      { t: textBox(f, "label", number(i), AGENDA_COLS.number.x, 0, AGENDA_COLS.number.width, { color: "primary" }), role: "label" as const },
      { t: textBox(f, "heading", item.heading, AGENDA_COLS.heading.x, 0, AGENDA_COLS.heading.width, { field: `items.${i}.heading` }), role: "heading" as const },
      ...(item.detail
        ? [{ t: textBox(f, "body", item.detail, AGENDA_COLS.detail.x, 0, AGENDA_COLS.detail.width, { color: "muted", field: `items.${i}.detail` }), role: "body" as const }]
        : []),
    ];
    // align-items: baseline
    const base = parts.map((x) => baselineOffset(x.t.style, lh(x.role)));
    const top = Math.max(...base);
    const contentH = Math.max(...parts.map((x, k) => top - base[k] + x.t.h));
    const border = ruleWidth(f);
    return {
      h: border + space(4) * 2 + contentH,
      place: (y: number): Shape[] => [
        rect(CONTENT.x, y, CONTENT.width, border, i === 0 ? "primary" : "rule"),
        ...parts.map((x, k) => ({ ...x.t, y: y + border + space(4) + top - base[k] })),
      ],
    };
  });
  return stack([...actionTitle(f, s.title), group(rows, { autoTop: true, autoBottom: true })]);
}

function problemSolution(s: SlideOfType<"problem_solution">, f: Look): Shape[] {
  const w = PROBLEM_SOLUTION_WIDTH;
  const part = (key: "problem" | "solution", labelColor: Paint, role: "heading" | "title", color: Paint) =>
    group([
      piece(textBox(f, "label", s[key].label, CONTENT.x, 0, w, { color: labelColor, field: `${key}.label` })),
      piece(textBox(f, role, s[key].text, CONTENT.x, 0, w, { color, field: `${key}.text` }), space(2)),
    ]);
  const problem = part("problem", "accent", "heading", "muted");
  const solution = part("solution", "primary", "title", "text");
  const body = group(
    [
      { h: problem.h, place: problem.place },
      piece(rect(CONTENT.x, 0, space(20), space(1), "primary"), space(6)),
      { h: solution.h, gapBefore: space(6), place: solution.place },
    ],
    { autoTop: true, autoBottom: true },
  );
  return stack([...actionTitle(f, s.title), body, ...sourceLine(f, s.source)]);
}

function processSteps(s: SlideOfType<"process_steps">, f: Look): Shape[] {
  const w = stepWidth(s.steps.length);
  const inner = w - 2 * STEP_PAD;
  const cards = s.steps.map((step, i) => {
    const x = CONTENT.x + i * (w + GRID.gutter);
    const num = textBox(f, "title", String(i + 1), x + STEP_PAD, 0, inner, { color: "primary" });
    const heading = textBox(f, "heading", step.heading, x + STEP_PAD, 0, inner, { field: `steps.${i}.heading` });
    const body = textBox(f, "body", step.body, x + STEP_PAD, 0, inner, { color: "muted", field: `steps.${i}.body` });
    return { x, num, heading, body, contentH: num.h + space(3) + heading.h + space(3) + body.h };
  });
  const h = Math.max(...cards.map((c) => c.contentH)) + 2 * STEP_PAD; // align-items: stretch
  const row: Block = {
    h,
    autoTop: true,
    autoBottom: true,
    place: (y) =>
      cards.flatMap((c) => {
        const top = y + STEP_PAD;
        return [
          rect(c.x, y, w, h, "surface", getStyle(f).radius),
          { ...c.num, y: top },
          { ...c.heading, y: top + c.num.h + space(3) },
          { ...c.body, y: top + c.num.h + space(3) + c.heading.h + space(3) },
        ];
      }),
  };
  return stack([...actionTitle(f, s.title), row, ...sourceLine(f, s.source)]);
}

function marketSize(s: SlideOfType<"market_size">, f: Look): Shape[] {
  const outer = MARKET_CIRCLES[0];
  const fills = ["surface", "accent", "primary"] as const;
  const valueColors = ["muted", "accent", "primary"] as const;
  const tiers = s.tiers.map((tier, i) => {
    const value = textBox(f, "title", tier.value, MARKET_TEXT.x, 0, MARKET_TEXT.width, { color: valueColors[i], field: `tiers.${i}.value` });
    const label = textBox(f, "heading", tier.label, MARKET_TEXT.x, 0, MARKET_TEXT.width, { field: `tiers.${i}.label` });
    const detail = tier.detail ? textBox(f, "body", tier.detail, MARKET_TEXT.x, 0, MARKET_TEXT.width, { color: "muted", field: `tiers.${i}.detail` }) : null;
    return group([piece(value), piece(label, space(1)), ...(detail ? [piece(detail, space(1))] : [])], { gapBefore: i ? space(5) : 0 });
  });
  const list = group(tiers.map((t) => ({ h: t.h, gapBefore: t.gapBefore, place: t.place })));
  const h = Math.max(outer, list.h); // align-items: center
  const row: Block = {
    h,
    autoTop: true,
    autoBottom: true,
    place: (y) => {
      const cy = y + (h - outer) / 2;
      return [
        ...MARKET_CIRCLES.map((d, i): Shape => ({ kind: "ellipse", x: CONTENT.x + (outer - d) / 2, y: cy + outer - d, w: d, h: d, fill: fills[i] })),
        ...list.place(y + (h - list.h) / 2),
      ];
    },
  };
  return stack([...actionTitle(f, s.title), row, ...sourceLine(f, s.source)]);
}

function pricingTiers(s: SlideOfType<"pricing_tiers">, f: Look): Shape[] {
  const w = planWidth(s.tiers.length);
  const inner = w - 2 * PLAN_PAD;
  const plans = s.tiers.map((tier, i) => {
    const pick = s.highlight === i;
    const x = CONTENT.x + i * (w + GRID.gutter);
    const tx = x + PLAN_PAD;
    const content = group([
      piece(textBox(f, "label", tier.name, tx, 0, inner, { color: pick ? "primary" : "muted", field: `tiers.${i}.name` })),
      piece(textBox(f, "title", tier.price, tx, 0, inner, { color: pick ? "primary" : "text", field: `tiers.${i}.price` }), space(3)),
      ...(tier.period ? [piece(textBox(f, "caption", tier.period, tx, 0, inner, { color: "muted", field: `tiers.${i}.period` }), space(3))] : []),
      piece(bulletBox(f, tier.features, tx, inner, pick ? "primary" : "muted", `tiers.${i}.features`), space(3) + space(2)),
    ]);
    return { x, pick, content };
  });
  const h = space(1) + 2 * PLAN_PAD + Math.max(...plans.map((p) => p.content.h)); // align-items: stretch
  const row: Block = {
    h,
    autoTop: true,
    autoBottom: true,
    place: (y) =>
      plans.flatMap((p) => [
        ...(p.pick ? [rect(p.x, y, w, h, "surface", getStyle(f).radius)] : []),
        rect(p.x, y, w, space(1), p.pick ? "primary" : "rule"),
        ...p.content.place(y + space(1) + PLAN_PAD),
      ]),
  };
  return stack([...actionTitle(f, s.title), row, ...sourceLine(f, s.source)]);
}

export function sceneFor(slide: Slide, family: Look): Scene {
  const shapes = (() => {
    switch (slide.type) {
      case "title":
        return title(slide, family);
      case "section_divider":
        return sectionDivider(slide, family);
      case "statement":
        return statement(slide, family);
      case "big_stat":
        return bigStat(slide, family);
      case "three_points":
        return threePoints(slide, family);
      case "two_column_compare":
        return twoColumnCompare(slide, family);
      case "timeline":
        return timeline(slide, family);
      case "chart_takeaway":
        return chartTakeaway(slide, family);
      case "quote":
        return quote(slide, family);
      case "closing_ask":
        return closingAsk(slide, family);
      case "agenda":
        return agenda(slide, family);
      case "problem_solution":
        return problemSolution(slide, family);
      case "process_steps":
        return processSteps(slide, family);
      case "market_size":
        return marketSize(slide, family);
      case "pricing_tiers":
        return pricingTiers(slide, family);
    }
  })();
  // The brand logo, as in SlideFrame. Only embedded when the caller supplied its bytes.
  const logo = brandOf(family)?.logo;
  if (logo && LOGO_SLIDES.includes(slide.type) && logo.url.startsWith("data:")) {
    shapes.push({ kind: "image", ...logoBox(logo), data: logo.url });
  }
  return { background: "background", shapes, notes: slide.notes };
}
