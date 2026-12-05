import { Text } from "../editing/Text";
import { variantOf } from "../layoutSelect";
import { colorVar, keepHyphens, typeStyle } from "../text";
import { columns, space, TYPE } from "../tokens";
import { ActionTitle, ContentArea, SourceLine } from "./parts";
import type { LayoutProps } from "./types";

/**
 * A customer or expert quote. Short quotes are set large; the heading font
 * (serif in editorial) carries the voice. Big quote mark in the accent colour.
 */
export function QuoteLayout({ slide, edit }: LayoutProps<"quote">) {
  // "large" only for short quotes (see layoutSelect).
  const big = variantOf(slide) === "large";
  const role = big ? "display" : "title";
  return (
    <ContentArea>
      {slide.title && <ActionTitle edit={edit}>{slide.title}</ActionTitle>}

      <figure style={{ margin: 0, marginBlock: "auto", width: columns(1, 10).width, display: "flex", flexDirection: "column", gap: space(5) }}>
        <span
          aria-hidden
          style={{
            ...typeStyle("display", "accent"),
            fontSize: TYPE.stat.size / 2,
            lineHeight: 0.6,
            height: space(8),
          }}
        >
          &ldquo;
        </span>
        <Text as="blockquote" path={["quote"]} edit={edit} style={{ ...typeStyle(role), fontWeight: TYPE.heading.weight, margin: 0 }}>
          {keepHyphens(slide.quote)}
        </Text>
        <figcaption style={{ display: "flex", flexDirection: "column", gap: space(1), paddingLeft: space(4), borderLeft: `${space(1) / 2}px solid ${colorVar("accent")}` }}>
          <Text as="span" path={["attribution", "name"]} edit={edit} style={typeStyle("heading")}>
            {slide.attribution.name}
          </Text>
          {slide.attribution.role && (
            <Text as="span" path={["attribution", "role"]} edit={edit} style={typeStyle("body", "muted")}>
              {slide.attribution.role}
            </Text>
          )}
        </figcaption>
      </figure>

      <SourceLine edit={edit}>{slide.source}</SourceLine>
    </ContentArea>
  );
}
