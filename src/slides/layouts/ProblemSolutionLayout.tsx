import { Text } from "../editing/Text";
import { colorVar, typeStyle } from "../text";
import { columns, space } from "../tokens";
import { ActionTitle, ContentArea, SourceLine } from "./parts";
import type { LayoutProps } from "./types";

export const PROBLEM_SOLUTION_WIDTH = columns(1, 10).width;

/**
 * The problem, quietly, then the answer, loudly: two bands split by a heavy
 * rule. The solution is set larger and in the primary colour.
 */
export function ProblemSolutionLayout({ slide, edit }: LayoutProps<"problem_solution">) {
  const width = PROBLEM_SOLUTION_WIDTH;
  return (
    <ContentArea>
      <ActionTitle edit={edit}>{slide.title}</ActionTitle>
      <div style={{ marginBlock: "auto", display: "flex", flexDirection: "column", gap: space(6), width }}>
        <div style={{ display: "flex", flexDirection: "column", gap: space(2) }}>
          <Text path={["problem", "label"]} edit={edit} style={typeStyle("label", "accent")}>
            {slide.problem.label}
          </Text>
          <Text path={["problem", "text"]} edit={edit} style={typeStyle("heading", "muted")}>
            {slide.problem.text}
          </Text>
        </div>
        <div aria-hidden style={{ height: space(1), width: space(20), background: colorVar("primary"), flexShrink: 0 }} />
        <div style={{ display: "flex", flexDirection: "column", gap: space(2) }}>
          <Text path={["solution", "label"]} edit={edit} style={typeStyle("label", "primary")}>
            {slide.solution.label}
          </Text>
          <Text path={["solution", "text"]} edit={edit} style={typeStyle("title")}>
            {slide.solution.text}
          </Text>
        </div>
      </div>
      <SourceLine edit={edit}>{slide.source}</SourceLine>
    </ContentArea>
  );
}
