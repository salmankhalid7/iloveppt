import { Text } from "../editing/Text";
import { colorVar, typeStyle } from "../text";
import { CONTENT, GRID, space } from "../tokens";
import { ActionTitle, ContentArea, SourceLine } from "./parts";
import type { LayoutProps } from "./types";

export const STEP_PAD = space(5);
export const stepWidth = (n: number) => (CONTENT.width - (n - 1) * GRID.gutter) / n;

/** 3–4 steps as equal cards on the surface colour, numbered large, all the same height. */
export function ProcessStepsLayout({ slide, edit }: LayoutProps<"process_steps">) {
  const w = stepWidth(slide.steps.length);
  return (
    <ContentArea>
      <ActionTitle edit={edit}>{slide.title}</ActionTitle>
      <ol style={{ marginBlock: "auto", padding: 0, listStyle: "none", display: "flex", gap: GRID.gutter, alignItems: "stretch" }}>
        {slide.steps.map((step, i) => (
          <li
            key={i}
            style={{
              width: w,
              flexShrink: 0,
              display: "flex",
              flexDirection: "column",
              gap: space(3),
              padding: STEP_PAD,
              background: colorVar("surface"),
              borderRadius: "var(--slide-radius)",
            }}
          >
            <p style={typeStyle("title", "primary")}>{i + 1}</p>
            <Text as="h3" path={["steps", i, "heading"]} edit={edit} style={typeStyle("heading")}>
              {step.heading}
            </Text>
            <Text path={["steps", i, "body"]} edit={edit} style={typeStyle("body", "muted")}>
              {step.body}
            </Text>
          </li>
        ))}
      </ol>
      <SourceLine edit={edit}>{slide.source}</SourceLine>
    </ContentArea>
  );
}
