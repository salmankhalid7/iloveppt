import { Text } from "../editing/Text";
import { variantOf } from "../layoutSelect";
import { colorVar, typeStyle } from "../text";
import { columns, GRID, space } from "../tokens";
import { ActionTitle, ContentArea, Rule, SourceLine } from "./parts";
import type { LayoutProps } from "./types";

/**
 * One huge number as the focal point. Short values sit left with supporting
 * points on the right; long values (e.g. "$12.5M/y") take the full width and
 * push the points below so 240px type never collides with them.
 */
export function BigStatLayout({ slide, edit }: LayoutProps<"big_stat">) {
  const points = slide.points ?? [];
  // "side" only when the value is short and there are points (see layoutSelect).
  const sideBySide = variantOf(slide) === "side";
  const statCols = sideBySide ? columns(1, 6) : columns(1, 12);
  const pointCols = sideBySide ? columns(7, 6) : columns(1, 12);

  return (
    <ContentArea>
      <ActionTitle edit={edit}>{slide.title}</ActionTitle>

      <div
        style={{
          marginBlock: "auto",
          display: "flex",
          flexDirection: sideBySide ? "row" : "column",
          alignItems: sideBySide ? "flex-end" : "flex-start",
          gap: sideBySide ? GRID.gutter : space(6),
        }}
      >
        <div style={{ width: statCols.width, display: "flex", flexDirection: "column", gap: space(3) }}>
          <Text path={["stat", "value"]} edit={edit} style={{ ...typeStyle("stat", "primary"), whiteSpace: "nowrap" }}>
            {slide.stat.value}
          </Text>
          <Text path={["stat", "label"]} edit={edit} style={typeStyle("heading", "muted")}>
            {slide.stat.label}
          </Text>
        </div>

        {points.length > 0 && (
          <ul
            style={{
              width: pointCols.width,
              margin: 0,
              padding: 0,
              listStyle: "none",
              display: "flex",
              flexDirection: sideBySide ? "column" : "row",
              gap: sideBySide ? space(3) : GRID.gutter,
            }}
          >
            {points.map((point, i) => (
              <li
                key={i}
                style={{ flex: sideBySide ? undefined : 1, display: "flex", flexDirection: "column", gap: space(3) }}
              >
                <Rule style={{ background: colorVar(i === 0 ? "accent" : "rule") }} />
                <Text path={["points", i]} edit={edit} style={typeStyle("body")}>
                  {point}
                </Text>
              </li>
            ))}
          </ul>
        )}
      </div>

      <SourceLine edit={edit}>{slide.source}</SourceLine>
    </ContentArea>
  );
}
