import { colorVar, typeStyle } from "../text";
import { columns, GRID, space } from "../tokens";
import { ActionTitle, ContentArea, SourceLine } from "./parts";
import type { LayoutProps } from "./types";

const SPANS = [columns(1, 4), columns(5, 4), columns(9, 4)];

/**
 * Action title, then three equal columns on the 12-col grid. Each column is
 * numbered, topped with a rule, and has a heading and one line of body.
 */
export function ThreePointsLayout({ slide }: LayoutProps<"three_points">) {
  return (
    <ContentArea>
      <ActionTitle>{slide.title}</ActionTitle>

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
          <li
            key={i}
            style={{
              width: SPANS[i].width,
              flexShrink: 0,
              display: "flex",
              flexDirection: "column",
              gap: space(3),
            }}
          >
            <div
              aria-hidden
              style={{
                height: space(1),
                width: "100%",
                background: colorVar(i === 0 ? "primary" : "rule"),
              }}
            />
            <p style={typeStyle("label", "primary")}>{String(i + 1).padStart(2, "0")}</p>
            <h3 style={typeStyle("heading")}>{point.heading}</h3>
            <p style={typeStyle("body", "muted")}>{point.body}</p>
          </li>
        ))}
      </ol>

      <SourceLine>{slide.source}</SourceLine>
    </ContentArea>
  );
}
