import type { CSSProperties } from "react";
import { donutPath, formatValue, niceScale, normalise, pieSlices } from "../chartMath";
import type { ChartSchema } from "../schema";
import { colorVar, typeStyle } from "../text";
import { lineHeightPx, space } from "../tokens";
import type { z } from "zod";

type ChartData = z.infer<typeof ChartSchema>;

/** Chart palette colour i, as a CSS variable set by SlideFrame. */
const seriesColor = (i: number) => `var(--slide-chart-${i})`;

const CAPTION = lineHeightPx("caption");
const abs: CSSProperties = { position: "absolute" };

/**
 * On-slide chart drawn with positioned HTML (text) and SVG (lines, donut), so
 * labels use the deck fonts and wrap. The Phase 3 exporter writes the same
 * data as a native, editable PowerPoint chart instead.
 */
export function Chart({ chart, width, height }: { chart: ChartData; width: number; height: number }) {
  const props = { chart, width, height };
  return (
    <div
      role="img"
      aria-label={`${chart.kind} chart: ${chart.series.map((s) => s.name).join(", ")}`}
      style={{ position: "relative", width, height, flexShrink: 0 }}
    >
      {chart.kind === "column" && <ColumnChart {...props} />}
      {chart.kind === "bar" && <BarChart {...props} />}
      {chart.kind === "line" && <LineChart {...props} />}
      {chart.kind === "pie" && <PieChart {...props} />}
    </div>
  );
}

type Props = { chart: ChartData; width: number; height: number };

/** Colour for bar `s` in category `c`: series colours, or highlight vs the rest for one series. */
function barColor(chart: ChartData, s: number, c: number): string {
  if (chart.series.length > 1) return seriesColor(s);
  if (chart.highlight === undefined) return seriesColor(0);
  return seriesColor(c === chart.highlight ? 0 : 1);
}

function Legend({ chart }: { chart: ChartData }) {
  if (chart.series.length < 2) return null;
  return (
    <div style={{ ...abs, left: 0, top: 0, display: "flex", gap: space(4) }}>
      {chart.series.map((s, i) => (
        <span key={i} style={{ display: "flex", alignItems: "center", gap: space(1), ...typeStyle("caption", "muted") }}>
          <span aria-hidden style={{ width: space(2), height: space(2), background: seriesColor(i) }} />
          {s.name}
        </span>
      ))}
    </div>
  );
}

const legendHeight = (chart: ChartData) => (chart.series.length > 1 ? CAPTION + space(3) : 0);
const allValues = (chart: ChartData) => chart.series.flatMap((s) => s.values);

function ColumnChart({ chart, width, height }: Props) {
  const n = chart.categories.length;
  const k = chart.series.length;
  const scale = niceScale(allValues(chart));
  const showValues = k * n <= 12;
  const plotTop = legendHeight(chart) + (showValues ? CAPTION + space(1) : 0);
  const labelArea = 2 * CAPTION + space(2);
  const plotH = height - plotTop - labelArea;
  const y = (v: number) => plotTop + (1 - normalise(v, scale)) * plotH;
  const zeroY = y(0);
  const groupW = width / n;
  const innerW = Math.min(groupW * 0.72, groupW - space(2));
  const barW = innerW / k;

  return (
    <>
      <Legend chart={chart} />
      {chart.categories.map((cat, c) => {
        const groupX = c * groupW + (groupW - innerW) / 2;
        return (
          <div key={c}>
            {chart.series.map((s, si) => {
              const v = s.values[c];
              const top = Math.min(y(v), zeroY);
              const h = Math.abs(y(v) - zeroY);
              const x = groupX + si * barW;
              return (
                <div key={si}>
                  <div style={{ ...abs, left: x, top, width: barW - (k > 1 ? space(1) / 2 : 0), height: h, background: barColor(chart, si, c) }} />
                  {showValues && (
                    <span
                      style={{
                        ...abs,
                        left: x - space(4),
                        width: barW + space(8),
                        top: v >= 0 ? top - CAPTION - space(1) : top + h + space(1),
                        textAlign: "center",
                        whiteSpace: "nowrap",
                        ...typeStyle("caption"),
                        fontWeight: c === chart.highlight ? 700 : 400,
                      }}
                    >
                      {formatValue(v, chart.unit)}
                    </span>
                  )}
                </div>
              );
            })}
            <span
              style={{
                ...abs,
                left: c * groupW + space(1),
                width: groupW - space(2),
                top: plotTop + plotH + space(2),
                textAlign: "center",
                ...typeStyle("caption", c === chart.highlight ? "text" : "muted"),
                fontWeight: c === chart.highlight ? 600 : 400,
              }}
            >
              {cat}
            </span>
          </div>
        );
      })}
      <div style={{ ...abs, left: 0, width, top: zeroY, height: "var(--slide-rule-width)", background: colorVar("muted") }} />
    </>
  );
}

function BarChart({ chart, width, height }: Props) {
  const n = chart.categories.length;
  const k = chart.series.length;
  const scale = niceScale(allValues(chart));
  const top0 = legendHeight(chart);
  const labelW = Math.round((width * 0.28) / space(1)) * space(1);
  const valueW = space(16);
  const plotX = labelW + space(3);
  const plotW = width - plotX - valueW;
  const rowH = Math.min(space(12), (height - top0) / n);
  const barH = Math.max(space(1), (rowH * 0.62) / k);
  const x = (v: number) => plotX + normalise(v, scale) * plotW;
  const zeroX = x(0);

  return (
    <>
      <Legend chart={chart} />
      {chart.categories.map((cat, c) => {
        const rowTop = top0 + c * rowH;
        const groupTop = rowTop + (rowH - barH * k) / 2;
        return (
          <div key={c}>
            <span
              style={{
                ...abs,
                left: 0,
                width: labelW,
                top: rowTop,
                height: rowH,
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
                textAlign: "right",
                ...typeStyle("caption", c === chart.highlight ? "text" : "muted"),
                fontWeight: c === chart.highlight ? 600 : 400,
              }}
            >
              {cat}
            </span>
            {chart.series.map((s, si) => {
              const v = s.values[c];
              const left = Math.min(x(v), zeroX);
              const w = Math.abs(x(v) - zeroX);
              const t = groupTop + si * barH;
              return (
                <div key={si}>
                  <div style={{ ...abs, left, top: t, width: w, height: barH - (k > 1 ? 2 : 0), background: barColor(chart, si, c) }} />
                  {(k === 1 || barH >= CAPTION) && (
                    <span
                      style={{
                        ...abs,
                        left: v >= 0 ? left + w + space(2) : left - space(2) - valueW,
                        width: valueW,
                        top: t + (barH - CAPTION) / 2,
                        textAlign: v >= 0 ? "left" : "right",
                        whiteSpace: "nowrap",
                        ...typeStyle("caption"),
                        fontWeight: c === chart.highlight ? 700 : 400,
                      }}
                    >
                      {formatValue(v, chart.unit)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        );
      })}
      <div style={{ ...abs, left: zeroX, top: top0, width: "var(--slide-rule-width)", height: n * rowH, background: colorVar("muted") }} />
    </>
  );
}

function LineChart({ chart, width, height }: Props) {
  const n = chart.categories.length;
  const scale = niceScale(allValues(chart));
  const axisW = space(12);
  const endPad = space(14);
  const plotTop = legendHeight(chart) + CAPTION / 2;
  const labelArea = 2 * CAPTION + space(2);
  const plotH = height - plotTop - labelArea;
  const plotW = width - axisW - endPad;
  const x = (i: number) => axisW + (n === 1 ? plotW / 2 : (i * plotW) / (n - 1));
  const y = (v: number) => plotTop + (1 - normalise(v, scale)) * plotH;
  // Category label box: never wider than twice the axis gutter, so the first
  // and last labels can't spill outside the chart box.
  const slot = Math.min(n === 1 ? plotW : plotW / (n - 1), 2 * axisW);

  return (
    <>
      <Legend chart={chart} />
      {scale.ticks.map((t) => (
        <div key={t}>
          <div
            style={{
              ...abs,
              left: axisW,
              width: plotW,
              top: y(t),
              height: t === 0 ? "var(--slide-rule-width)" : 1,
              background: colorVar(t === 0 ? "muted" : "rule"),
            }}
          />
          <span
            style={{ ...abs, left: 0, width: axisW - space(2), top: y(t) - CAPTION / 2, textAlign: "right", ...typeStyle("caption", "muted") }}
          >
            {formatValue(t, chart.unit)}
          </span>
        </div>
      ))}
      <svg width={width} height={height} style={{ ...abs, left: 0, top: 0, overflow: "visible" }} aria-hidden>
        {chart.series.map((s, si) => (
          <g key={si}>
            <polyline
              points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
              fill="none"
              stroke={seriesColor(si)}
              strokeWidth={space(1) / 2 + 1}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {s.values.map((v, i) => (
              <circle
                key={i}
                cx={x(i)}
                cy={y(v)}
                r={i === chart.highlight || i === n - 1 ? space(1) : space(1) / 2 + 1}
                fill={seriesColor(si)}
                stroke={colorVar("background")}
                strokeWidth={2}
              />
            ))}
          </g>
        ))}
      </svg>
      {/* Value labels: last point of each series, plus the highlighted point. */}
      {chart.series.flatMap((s, si) =>
        [...new Set([n - 1, chart.highlight].filter((i): i is number => i !== undefined))].map((i) => (
          <span
            key={`${si}-${i}`}
            style={{
              ...abs,
              left: x(i) + space(2),
              top: y(s.values[i]) - CAPTION - space(1),
              whiteSpace: "nowrap",
              ...typeStyle("caption"),
              fontWeight: 700,
              color: seriesColor(si),
            }}
          >
            {formatValue(s.values[i], chart.unit)}
          </span>
        )),
      )}
      {chart.categories.map((cat, i) => (
        <span
          key={i}
          style={{
            ...abs,
            left: x(i) - slot / 2,
            width: slot,
            top: plotTop + plotH + space(2),
            textAlign: "center",
            ...typeStyle("caption", i === chart.highlight ? "text" : "muted"),
            fontWeight: i === chart.highlight ? 600 : 400,
          }}
        >
          {cat}
        </span>
      ))}
    </>
  );
}

function PieChart({ chart, width, height }: Props) {
  const values = chart.series[0].values;
  const slices = pieSlices(values);
  const d = Math.min(height * 0.86, width * 0.5);
  const r = d / 2;
  const inner = r * 0.58;
  const legendX = d + space(8);
  const highlighted = chart.highlight !== undefined ? slices[chart.highlight] : undefined;
  const rowGap = space(3);
  const rowH = lineHeightPx("body") + CAPTION;
  const legendTop = (height - (slices.length * rowH + (slices.length - 1) * rowGap)) / 2;

  return (
    <>
      <svg width={d} height={d} style={{ ...abs, left: 0, top: (height - d) / 2 }} aria-hidden>
        {slices.map((s) => (
          <path
            key={s.index}
            d={donutPath(r, r, r, inner, s.startAngle, s.endAngle)}
            fill={seriesColor(s.index)}
            stroke={colorVar("background")}
            strokeWidth={3}
          />
        ))}
      </svg>
      {highlighted && (
        <span
          style={{
            ...abs,
            left: 0,
            width: d,
            top: (height - lineHeightPx("title")) / 2,
            textAlign: "center",
            ...typeStyle("title"),
          }}
        >
          {formatValue(Math.round(highlighted.share * 1000) / 10, "%")}
        </span>
      )}
      <ul style={{ ...abs, left: legendX, top: legendTop, margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: rowGap }}>
        {slices.map((s) => (
          <li key={s.index} style={{ display: "flex", gap: space(2), alignItems: "flex-start" }}>
            <span aria-hidden style={{ width: space(3), height: space(3), marginTop: (lineHeightPx("body") - space(3)) / 2, background: seriesColor(s.index), flexShrink: 0 }} />
            <span style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ ...typeStyle("body"), fontWeight: s.index === chart.highlight ? 600 : 400 }}>
                {chart.categories[s.index]}
              </span>
              <span style={typeStyle("caption", "muted")}>
                {formatValue(s.value, chart.unit)} · {formatValue(Math.round(s.share * 1000) / 10, "%")}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
