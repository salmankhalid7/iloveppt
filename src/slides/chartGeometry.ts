import type { z } from "zod";
import { niceScale, type Scale } from "./chartMath";
import type { ChartSchema } from "./schema";
import { lineHeightPx, space } from "./tokens";

/**
 * Chart geometry in px within the chart box, shared by the on-screen chart
 * (src/slides/layouts/Chart.tsx) and the PowerPoint exporter, so native
 * PowerPoint charts use the same plot area, axis range and bar spacing.
 */

type ChartData = z.infer<typeof ChartSchema>;

export const CHART_CAPTION = lineHeightPx("caption");

const values = (chart: ChartData) => chart.series.flatMap((s) => s.values);
export const legendHeight = (chart: ChartData) => (chart.series.length > 1 ? CHART_CAPTION + space(3) : 0);

export interface ColumnGeometry {
  scale: Scale;
  showValues: boolean;
  plotTop: number;
  plotH: number;
  groupW: number;
  innerW: number;
  barW: number;
}

export function columnGeometry(chart: ChartData, width: number, height: number): ColumnGeometry {
  const n = chart.categories.length;
  const k = chart.series.length;
  const showValues = k * n <= 12;
  const plotTop = legendHeight(chart) + (showValues ? CHART_CAPTION + space(1) : 0);
  const labelArea = 2 * CHART_CAPTION + space(2);
  const groupW = width / n;
  const innerW = Math.min(groupW * 0.72, groupW - space(2));
  return {
    scale: niceScale(values(chart)),
    showValues,
    plotTop,
    plotH: height - plotTop - labelArea,
    groupW,
    innerW,
    barW: innerW / k,
  };
}

export interface BarGeometry {
  scale: Scale;
  top0: number;
  labelW: number;
  valueW: number;
  plotX: number;
  plotW: number;
  rowH: number;
  barH: number;
}

export function barGeometry(chart: ChartData, width: number, height: number): BarGeometry {
  const n = chart.categories.length;
  const k = chart.series.length;
  const top0 = legendHeight(chart);
  const labelW = Math.round((width * 0.28) / space(1)) * space(1);
  const valueW = space(16);
  const plotX = labelW + space(3);
  const rowH = Math.min(space(12), (height - top0) / n);
  return {
    scale: niceScale(values(chart)),
    top0,
    labelW,
    valueW,
    plotX,
    plotW: width - plotX - valueW,
    rowH,
    barH: Math.max(space(1), (rowH * 0.62) / k),
  };
}

export interface LineGeometry {
  scale: Scale;
  axisW: number;
  endPad: number;
  plotTop: number;
  plotH: number;
  plotW: number;
}

export function lineGeometry(chart: ChartData, width: number, height: number): LineGeometry {
  const axisW = space(12);
  const endPad = space(14);
  const plotTop = legendHeight(chart) + CHART_CAPTION / 2;
  const labelArea = 2 * CHART_CAPTION + space(2);
  return {
    scale: niceScale(values(chart)),
    axisW,
    endPad,
    plotTop,
    plotH: height - plotTop - labelArea,
    plotW: width - axisW - endPad,
  };
}

export interface PieGeometry {
  /** Donut diameter. */
  d: number;
  /** Inner radius as a share of the outer radius. */
  holeShare: number;
  legendX: number;
}

export function pieGeometry(_chart: ChartData, width: number, height: number): PieGeometry {
  const d = Math.min(height * 0.86, width * 0.5);
  return { d, holeShare: 0.58, legendX: d + space(8) };
}
