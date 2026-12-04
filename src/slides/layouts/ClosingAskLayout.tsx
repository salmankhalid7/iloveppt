import { colorVar, keepHyphens, typeStyle } from "../text";
import { columns, GRID, lineHeightPx, space } from "../tokens";
import { AccentBar, ContentArea, Rule } from "./parts";
import type { LayoutProps } from "./types";

/**
 * The last slide: the ask in display type, up to three supporting points in a
 * row on the grid, and contact details along the bottom.
 */
export function ClosingAskLayout({ slide }: LayoutProps<"closing_ask">) {
  const points = slide.points ?? [];
  const span = columns(1, 4).width;
  return (
    <ContentArea>
      <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: space(5), width: columns(1, 10).width }}>
        <AccentBar color="accent" />
        <h2 style={typeStyle("display")}>{keepHyphens(slide.title)}</h2>
      </div>

      {points.length > 0 && (
        <ul style={{ margin: 0, marginTop: space(10), padding: 0, listStyle: "none", display: "flex", gap: GRID.gutter }}>
          {points.map((point, i) => (
            <li
              key={i}
              style={{
                width: span,
                flexShrink: 0,
                paddingTop: space(3),
                borderTop: `var(--slide-rule-width) solid ${colorVar("rule")}`,
                ...typeStyle("body"),
              }}
            >
              {point}
            </li>
          ))}
        </ul>
      )}

      <div style={{ marginTop: space(12), display: "flex", flexDirection: "column", gap: space(3) }}>
        <Rule />
        <p style={{ ...typeStyle("heading", "primary"), minHeight: lineHeightPx("heading") }}>{slide.contact}</p>
      </div>
    </ContentArea>
  );
}
