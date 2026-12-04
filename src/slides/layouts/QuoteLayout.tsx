import { countWords } from "../schema";
import { colorVar, keepHyphens, typeStyle } from "../text";
import { columns, space, TYPE } from "../tokens";
import { ActionTitle, ContentArea, SourceLine } from "./parts";
import type { LayoutProps } from "./types";

/** Quotes up to this many words use display size; longer ones drop to title size. */
export const QUOTE_DISPLAY_MAX_WORDS = 18;

/**
 * A customer or expert quote. Short quotes are set large; the heading font
 * (serif in editorial) carries the voice. Big quote mark in the accent colour.
 */
export function QuoteLayout({ slide }: LayoutProps<"quote">) {
  const big = countWords(slide.quote) <= QUOTE_DISPLAY_MAX_WORDS;
  const role = big ? "display" : "title";
  return (
    <ContentArea>
      {slide.title && <ActionTitle>{slide.title}</ActionTitle>}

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
        <blockquote style={{ ...typeStyle(role), fontWeight: TYPE.heading.weight, margin: 0 }}>
          {keepHyphens(slide.quote)}
        </blockquote>
        <figcaption style={{ display: "flex", flexDirection: "column", gap: space(1), paddingLeft: space(4), borderLeft: `${space(1) / 2}px solid ${colorVar("accent")}` }}>
          <span style={typeStyle("heading")}>{slide.attribution.name}</span>
          {slide.attribution.role && <span style={typeStyle("body", "muted")}>{slide.attribution.role}</span>}
        </figcaption>
      </figure>

      <SourceLine>{slide.source}</SourceLine>
    </ContentArea>
  );
}
