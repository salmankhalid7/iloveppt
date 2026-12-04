import PptxGenJS from "pptxgenjs";
import type { z } from "zod";
import { pptxColor } from "@/slides/color";
import { baselineOffset, exactSpacingBaseline } from "@/slides/measure";
import type { ChartSchema, DeckContent, StyleFamily } from "@/slides/schema";
import { CANVAS, STYLE_FAMILIES, TYPE } from "@/slides/tokens";
import { sceneFor } from "./layouts";
import type { ChartShape, Paint, RectShape, Scene, TextShape } from "./scene";

/**
 * Scene → PowerPoint. Units: the canvas is 1920×1080 px on a 13.333×7.5 in
 * slide, so 1 px = 1/144 in = 0.5 pt.
 */

const IN_PER_PX = 13.333 / CANVAS.width;
const PT_PER_PX = 0.5;
const inch = (px: number) => Number((px * IN_PER_PX).toFixed(4));
const pt = (px: number) => Number((px * PT_PER_PX).toFixed(2));

function colorOf(paint: Paint, family: StyleFamily): string {
  const s = STYLE_FAMILIES[family];
  return pptxColor(typeof paint === "string" ? s.colors[paint] : s.chart[paint.chart % s.chart.length]);
}

/**
 * PowerPoint picks faces by name: weights other than regular/bold are separate
 * faces ("Inter SemiBold"). If a viewer lacks the font, PowerPoint substitutes
 * a default; the token fallbacks (Arial/Georgia) are what we measured against.
 */
export function fontFace(family: string, weight: number): { face: string; bold: boolean } {
  if (weight >= 700) return { face: family, bold: true };
  if (weight >= 600) return { face: `${family} SemiBold`, bold: false };
  return { face: family, bold: false };
}

function addText(slide: PptxGenJS.Slide, t: TextShape, family: StyleFamily) {
  const { face, bold } = fontFace(t.style.family, t.style.weight);
  const n = t.paragraphs.length;
  const runs = t.paragraphs.map((p, i) => ({
    text: t.style.uppercase ? p.toUpperCase() : p,
    options: {
      breakLine: i < n - 1,
      ...(t.bullet ? { bullet: { characterCode: "25AA", indent: pt(32) } } : {}),
      ...(t.paraGap && i < n - 1 ? { paraSpaceAfter: pt(t.paraGap) } : {}),
    },
  }));
  // Line the first baseline up with the browser's (see exactSpacingBaseline).
  const dy = baselineOffset(t.style, t.lineHeight) - exactSpacingBaseline(t.style, t.lineHeight);
  slide.addText(runs, {
    x: inch(t.x),
    y: inch(t.y + dy),
    w: inch(t.w),
    // A little slack so PowerPoint's own rounding never pushes the last line out.
    h: inch(t.h * 1.02 + 2),
    margin: 0,
    valign: "top",
    align: t.align,
    fontFace: face,
    bold,
    fontSize: pt(t.style.size),
    color: colorOf(t.color, family),
    charSpacing: t.style.tracking ? pt(t.style.tracking * t.style.size) : undefined,
    lineSpacing: pt(t.lineHeight),
    fit: "none",
    wrap: true,
    isTextBox: true,
  });
}

function addRect(pptx: PptxGenJS, slide: PptxGenJS.Slide, r: RectShape, family: StyleFamily) {
  const rounded = r.kind === "rect" && r.radius;
  const shape = r.kind === "ellipse" ? pptx.ShapeType.ellipse : rounded ? pptx.ShapeType.roundRect : pptx.ShapeType.rect;
  slide.addShape(shape, {
    x: inch(r.x),
    y: inch(r.y),
    w: inch(r.w),
    h: inch(r.h),
    fill: { color: colorOf(r.fill, family) },
    line: { type: "none" },
    ...(rounded ? { rectRadius: Math.min(1, r.radius! / (Math.min(r.w, r.h) / 2)) } : {}),
  });
}

/** Excel-style number format matching formatValue(): units, separators, 1 decimal. */
export function numberFormat(values: number[], unit?: string): string {
  const num = values.every(Number.isInteger) ? "#,##0" : "#,##0.0";
  const q = (s: string) => (s ? `"${s}"` : "");
  let pos = num;
  if (unit && /^[$€£¥₹]/.test(unit)) pos = `${q(unit[0])}${num}${q(unit.slice(1))}`;
  else if (unit === "%" || unit === "x" || unit === "×") pos = `${num}${q(unit)}`;
  else if (unit) pos = `${num}${q(" " + unit)}`;
  // positive;negative;zero — an empty zero section hides the 0s of the highlight trick.
  return `${pos};-${pos};`;
}

function addChart(pptx: PptxGenJS, slide: PptxGenJS.Slide, c: ChartShape, family: StyleFamily) {
  const chart: z.infer<typeof ChartSchema> = c.chart;
  const s = STYLE_FAMILIES[family];
  const body = fontFace(s.fonts.body.family, 400).face;
  const text = (role: "text" | "muted") => pptxColor(s.colors[role]);
  const captionPt = pt(TYPE.caption.size);
  const pos = { x: inch(c.x), y: inch(c.y), w: inch(c.w), h: inch(c.h) };
  const common = {
    ...pos,
    catAxisLabelFontFace: body,
    catAxisLabelFontSize: captionPt,
    catAxisLabelColor: text("muted"),
    valAxisLabelFontFace: body,
    valAxisLabelFontSize: captionPt,
    valAxisLabelColor: text("muted"),
    dataLabelFontFace: body,
    dataLabelFontSize: captionPt,
    dataLabelColor: text("text"),
    legendFontFace: body,
    legendFontSize: captionPt,
    legendColor: text("muted"),
    showTitle: false,
  };
  const all = chart.series.flatMap((x) => x.values);
  const formatCode = numberFormat(all, chart.unit);

  if (chart.kind === "pie") {
    slide.addChart(
      pptx.ChartType.doughnut,
      [{ name: chart.series[0].name, labels: chart.categories, values: chart.series[0].values }],
      {
        ...common,
        holeSize: 58,
        chartColors: chart.categories.map((_, i) => colorOf({ chart: i }, family)),
        showLegend: true,
        legendPos: "r",
        showPercent: true,
        showValue: false,
        dataLabelColor: pptxColor(s.colors.background),
        firstSliceAng: 0,
      },
    );
    return;
  }

  if (chart.kind === "line") {
    slide.addChart(
      pptx.ChartType.line,
      chart.series.map((x) => ({ name: x.name, labels: chart.categories, values: x.values })),
      {
        ...common,
        chartColors: chart.series.map((_, i) => colorOf({ chart: i }, family)),
        lineSize: 2.5,
        lineDataSymbol: "circle",
        lineDataSymbolSize: 7,
        showLegend: chart.series.length > 1,
        legendPos: "t",
        valAxisLabelFormatCode: formatCode,
        valGridLine: { color: text("muted"), size: 0.5, style: "solid" },
        catGridLine: { style: "none" },
      },
    );
    return;
  }

  // column / bar
  const horizontal = chart.kind === "bar";
  // PowerPoint draws horizontal bars bottom-up; reverse to read top-down like the editor.
  const order = (xs: number[]) => (horizontal ? [...xs].reverse() : xs);
  const labels = horizontal ? [...chart.categories].reverse() : chart.categories;
  let data;
  let colors: string[];
  let overlaid = false;
  if (chart.series.length === 1 && chart.highlight !== undefined) {
    // Highlight: two fully overlapping series (one holds only the highlighted
    // value), so one bar gets its own colour and the chart stays editable.
    // Overlap, not stacking, so value labels can sit outside the bar end.
    const values = chart.series[0].values;
    const rest = values.map((v, i) => (i === chart.highlight ? 0 : v));
    const hi = values.map((v, i) => (i === chart.highlight ? v : 0));
    data = [
      { name: chart.series[0].name, labels, values: order(rest) },
      { name: `${chart.series[0].name} (highlight)`, labels, values: order(hi) },
    ];
    colors = [colorOf({ chart: 1 }, family), colorOf({ chart: 0 }, family)];
    overlaid = true;
  } else {
    data = chart.series.map((x) => ({ name: x.name, labels, values: order(x.values) }));
    colors = chart.series.map((_, i) => colorOf({ chart: i }, family));
  }
  slide.addChart(pptx.ChartType.bar, data, {
    ...common,
    barDir: horizontal ? "bar" : "col",
    barGrouping: "clustered",
    barOverlapPct: overlaid ? 100 : 0,
    barGapWidthPct: 40,
    chartColors: colors,
    showValue: true,
    dataLabelPosition: "outEnd",
    dataLabelFormatCode: formatCode,
    valAxisHidden: true,
    valGridLine: { style: "none" },
    catGridLine: { style: "none" },
    showLegend: chart.series.length > 1,
    legendPos: "t",
  });
}

export function addScene(pptx: PptxGenJS, scene: Scene, family: StyleFamily) {
  const slide = pptx.addSlide();
  slide.background = { color: colorOf(scene.background, family) };
  for (const shape of scene.shapes) {
    if (shape.kind === "text") addText(slide, shape, family);
    else if (shape.kind === "chart") addChart(pptx, slide, shape, family);
    else addRect(pptx, slide, shape, family);
  }
  if (scene.notes) slide.addNotes(scene.notes);
}

/** Build the .pptx for a deck. Returns the file bytes. */
export async function exportDeckToPptx(deck: DeckContent): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE"; // 13.333 × 7.5 in = 16:9
  pptx.title = deck.title;
  pptx.company = "iloveppt";
  const s = STYLE_FAMILIES[deck.styleFamily];
  pptx.theme = { headFontFace: s.fonts.heading.family, bodyFontFace: s.fonts.body.family };
  for (const slide of deck.slides) addScene(pptx, sceneFor(slide, deck.styleFamily), deck.styleFamily);
  return (await pptx.write({ outputType: "nodebuffer" })) as Buffer;
}
