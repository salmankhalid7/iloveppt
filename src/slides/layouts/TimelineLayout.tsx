import { colorVar, typeStyle } from "../text";
import { GRID, space } from "../tokens";
import { ActionTitle, ContentArea, SourceLine } from "./parts";
import type { LayoutProps } from "./types";

const DOT = space(3); // 24px

/**
 * 3–5 steps along a horizontal line. Steps share the width equally; the last
 * step (the destination) is marked in the accent colour.
 */
export function TimelineLayout({ slide }: LayoutProps<"timeline">) {
  const last = slide.steps.length - 1;
  return (
    <ContentArea>
      <ActionTitle>{slide.title}</ActionTitle>

      <ol
        style={{
          marginBlock: "auto",
          padding: 0,
          listStyle: "none",
          position: "relative",
          display: "flex",
          gap: GRID.gutter,
        }}
      >
        {/* The track runs through the dot centres, from the first dot to the end. */}
        <div
          aria-hidden
          style={{
            position: "absolute",
            left: DOT / 2,
            right: 0,
            top: `calc(${DOT / 2}px - var(--slide-rule-width) / 2)`,
            height: "var(--slide-rule-width)",
            background: colorVar("rule"),
          }}
        />
        {slide.steps.map((step, i) => (
          <li
            key={i}
            style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: space(3), position: "relative" }}
          >
            <span
              aria-hidden
              style={{
                width: DOT,
                height: DOT,
                borderRadius: "50%",
                background: colorVar(i === last ? "accent" : "primary"),
                boxShadow: `0 0 0 ${space(1)}px ${colorVar("background")}`,
                marginBottom: space(2),
              }}
            />
            <p style={typeStyle("label", i === last ? "accent" : "primary")}>{step.label}</p>
            <h3 style={typeStyle("heading")}>{step.heading}</h3>
            {step.body && <p style={typeStyle("body", "muted")}>{step.body}</p>}
          </li>
        ))}
      </ol>

      <SourceLine>{slide.source}</SourceLine>
    </ContentArea>
  );
}
