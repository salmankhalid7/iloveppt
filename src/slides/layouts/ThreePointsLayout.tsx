import { Text } from "../editing/Text";
import { variantOf } from "../layoutSelect";
import { colorVar, typeStyle } from "../text";
import { columns, GRID, space } from "../tokens";
import { ActionTitle, ContentArea, SourceLine } from "./parts";
import type { LayoutProps } from "./types";

const SPANS = [columns(1, 4), columns(5, 4), columns(9, 4)];
const ROW = { number: columns(1, 1), heading: columns(2, 4), body: columns(6, 7) };

const number = (i: number) => String(i + 1).padStart(2, "0");

/**
 * Three parallel points. "columns": three equal 4-column cards (short text).
 * "rows": full-width rows (number · heading · body) for longer text.
 */
export function ThreePointsLayout({ slide, edit }: LayoutProps<"three_points">) {
  return (
    <ContentArea>
      <ActionTitle edit={edit}>{slide.title}</ActionTitle>
      {variantOf(slide) === "rows" ? <Rows slide={slide} edit={edit} /> : <Columns slide={slide} edit={edit} />}
      <SourceLine edit={edit}>{slide.source}</SourceLine>
    </ContentArea>
  );
}

function Columns({ slide, edit }: Pick<LayoutProps<"three_points">, "slide" | "edit">) {
  return (
    <ol
      style={{
        marginBlock: "auto",
        padding: 0,
        listStyle: "none",
        display: "flex",
        alignItems: "flex-start",
        // Column widths + gutters add up to the full content width exactly.
        gap: GRID.gutter,
      }}
    >
      {slide.points.map((point, i) => (
        <li key={i} style={{ width: SPANS[i].width, flexShrink: 0, display: "flex", flexDirection: "column", gap: space(3) }}>
          <div aria-hidden style={{ height: space(1), width: "100%", background: colorVar(i === 0 ? "primary" : "rule") }} />
          <p style={typeStyle("label", "primary")}>{number(i)}</p>
          <Text as="h3" path={["points", i, "heading"]} edit={edit} style={typeStyle("heading")}>
            {point.heading}
          </Text>
          <Text path={["points", i, "body"]} edit={edit} style={typeStyle("body", "muted")}>
            {point.body}
          </Text>
        </li>
      ))}
    </ol>
  );
}

function Rows({ slide, edit }: Pick<LayoutProps<"three_points">, "slide" | "edit">) {
  return (
    <ol style={{ marginBlock: "auto", padding: 0, listStyle: "none", display: "flex", flexDirection: "column" }}>
      {slide.points.map((point, i) => (
        <li
          key={i}
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: GRID.gutter,
            paddingBlock: space(5),
            borderTop: i === 0 ? `${space(1)}px solid ${colorVar("primary")}` : `var(--slide-rule-width) solid ${colorVar("rule")}`,
          }}
        >
          <p style={{ ...typeStyle("label", "primary"), width: ROW.number.width, flexShrink: 0 }}>{number(i)}</p>
          <Text as="h3" path={["points", i, "heading"]} edit={edit} style={{ ...typeStyle("heading"), width: ROW.heading.width, flexShrink: 0 }}>
            {point.heading}
          </Text>
          <Text path={["points", i, "body"]} edit={edit} style={{ ...typeStyle("body", "muted"), width: ROW.body.width, flexShrink: 0 }}>
            {point.body}
          </Text>
        </li>
      ))}
    </ol>
  );
}
