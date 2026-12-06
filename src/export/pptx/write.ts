import PptxGenJS from "pptxgenjs";
import type { z } from "zod";
import { pptxColor } from "@/slides/color";
import { barGeometry, columnGeometry, lineGeometry, pieGeometry } from "@/slides/chartGeometry";
import { baselineOffset, exactSpacingBaseline } from "@/slides/measure";
import type { ChartSchema, DeckContent } from "@/slides/schema";
import { CANVAS, getStyle, TYPE, type Brand, type Look } from "@/slides/tokens";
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

function colorOf(paint: Paint, family: Look): string {
  const s = getStyle(family);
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

function addText(slide: PptxGenJS.Slide, t: TextShape, family: Look) {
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

function addRect(pptx: PptxGenJS, slide: PptxGenJS.Slide, r: RectShape, family: Look) {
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

/** A plot-area rectangle in chart-box px as PowerPoint's 0–1 fractions. */
function plotLayout(c: ChartShape, x: number, y: number, w: number, h: number) {
  const f = (v: number, total: number) => Number(Math.min(1, Math.max(0, v / total)).toFixed(4));
  return { x: f(x, c.w), y: f(y, c.h), w: f(w, c.w), h: f(h, c.h) };
}

function addChart(pptx: PptxGenJS, slide: PptxGenJS.Slide, c: ChartShape, family: Look) {
  const chart: z.infer<typeof ChartSchema> = c.chart;
  const s = getStyle(family);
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
        holeSize: Math.round(pieGeometry(chart, c.w, c.h).holeShare * 100),
        // Same donut size and position as the editor (left, vertically centred).
        layout: plotLayout(c, 0, (c.h - pieGeometry(chart, c.w, c.h).d) / 2, pieGeometry(chart, c.w, c.h).d, pieGeometry(chart, c.w, c.h).d),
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
        ...(() => {
          const g = lineGeometry(chart, c.w, c.h);
          return {
            layout: plotLayout(c, g.axisW, g.plotTop, g.plotW, g.plotH),
            valAxisMinVal: g.scale.min,
            valAxisMaxVal: g.scale.max,
            valAxisMajorUnit: g.scale.step,
          };
        })(),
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
  // Plot area, axis range and bar spacing from the editor's chart geometry.
  const k = overlaid ? 1 : chart.series.length;
  let geometry;
  if (horizontal) {
    const g = barGeometry(chart, c.w, c.h);
    const n = chart.categories.length;
    geometry = {
      layout: plotLayout(c, g.plotX, g.top0, g.plotW, g.rowH * n),
      scale: g.scale,
      // PowerPoint's gap is relative to one bar's thickness.
      gapPct: ((g.rowH - g.barH * k) / g.barH) * 100,
    };
  } else {
    const g = columnGeometry(chart, c.w, c.h);
    geometry = {
      layout: plotLayout(c, 0, g.plotTop, c.w, g.plotH),
      scale: g.scale,
      gapPct: ((g.groupW - g.innerW) / (g.innerW / k)) * 100,
    };
  }
  slide.addChart(pptx.ChartType.bar, data, {
    ...common,
    barDir: horizontal ? "bar" : "col",
    barGrouping: "clustered",
    barOverlapPct: overlaid ? 100 : 0,
    barGapWidthPct: Math.round(Math.min(500, Math.max(0, geometry.gapPct))),
    layout: geometry.layout,
    valAxisMinVal: geometry.scale.min,
    valAxisMaxVal: geometry.scale.max,
    valAxisMajorUnit: geometry.scale.step,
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

export function addScene(pptx: PptxGenJS, scene: Scene, family: Look) {
  const slide = pptx.addSlide();
  slide.background = { color: colorOf(scene.background, family) };
  for (const shape of scene.shapes) {
    if (shape.kind === "text") addText(slide, shape, family);
    else if (shape.kind === "chart") addChart(pptx, slide, shape, family);
    else if (shape.kind === "image") {
      slide.addImage({
        data: shape.data.replace(/^data:/, ""),
        x: shape.x * IN_PER_PX,
        y: shape.y * IN_PER_PX,
        w: shape.w * IN_PER_PX,
        h: shape.h * IN_PER_PX,
      });
    } else addRect(pptx, slide, shape, family);
  }
  if (scene.notes) slide.addNotes(scene.notes);
}

/** Build the .pptx for a deck. Returns the file bytes. */
export async function exportDeckToPptx(deck: DeckContent, brand?: Brand): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE"; // 13.333 × 7.5 in = 16:9
  pptx.title = deck.title;
  pptx.company = "iloveppt";
  const look: Look = brand ? { family: deck.styleFamily, brand } : deck.styleFamily;
  const s = getStyle(look);
  pptx.theme = { headFontFace: s.fonts.heading.family, bodyFontFace: s.fonts.body.family };
  for (const slide of deck.slides) addScene(pptx, sceneFor(slide, look), look);
  return (await pptx.write({ outputType: "nodebuffer" })) as Buffer;
}
