import { Text } from "../editing/Text";
import { colorVar, keepHyphens, typeStyle } from "../text";
import { columns, GRID, space } from "../tokens";
import { ContentArea } from "./parts";
import type { LayoutProps } from "./types";

export const AGENDA_COLS = { number: columns(1, 1), heading: columns(2, 5), detail: columns(7, 6) };

const number = (i: number) => String(i + 1).padStart(2, "0");

/** What the talk covers: 3–5 numbered rows (number · item · optional detail). */
export function AgendaLayout({ slide, edit }: LayoutProps<"agenda">) {
  return (
    <ContentArea>
      <Text as="h2" path={["title"]} edit={edit} style={{ ...typeStyle("title"), width: columns(1, 10).width, flexShrink: 0 }}>
        {keepHyphens(slide.title)}
      </Text>
      <ol style={{ marginBlock: "auto", padding: 0, listStyle: "none", display: "flex", flexDirection: "column" }}>
        {slide.items.map((item, i) => (
          <li
            key={i}
            style={{
              display: "flex",
              alignItems: "baseline",
              gap: GRID.gutter,
              paddingBlock: space(4),
              borderTop: `var(--slide-rule-width) solid ${colorVar(i === 0 ? "primary" : "rule")}`,
            }}
          >
            <p style={{ ...typeStyle("label", "primary"), width: AGENDA_COLS.number.width, flexShrink: 0 }}>{number(i)}</p>
            <Text as="h3" path={["items", i, "heading"]} edit={edit} style={{ ...typeStyle("heading"), width: AGENDA_COLS.heading.width, flexShrink: 0 }}>
              {item.heading}
            </Text>
            {item.detail && (
              <Text path={["items", i, "detail"]} edit={edit} style={{ ...typeStyle("body", "muted"), width: AGENDA_COLS.detail.width, flexShrink: 0 }}>
                {item.detail}
              </Text>
            )}
          </li>
        ))}
      </ol>
    </ContentArea>
  );
}
