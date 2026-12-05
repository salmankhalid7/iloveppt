import { Text } from "../editing/Text";
import { typeStyle } from "../text";
import { columns, GRID, space } from "../tokens";
import { Chart } from "./Chart";
import { AccentBar, ActionTitle, ContentArea, SourceLine } from "./parts";
import type { LayoutProps } from "./types";

/** Chart box: 8 columns wide, fixed height so the chart maths has real numbers. */
export const CHART_BOX = { width: columns(1, 8).width, height: space(68) };

/** One chart (left 8 columns) and the one insight it proves (right 4 columns). */
export function ChartTakeawayLayout({ slide, edit }: LayoutProps<"chart_takeaway">) {
  return (
    <ContentArea>
      <ActionTitle edit={edit}>{slide.title}</ActionTitle>

      <div style={{ marginBlock: "auto", display: "flex", gap: GRID.gutter, alignItems: "center" }}>
        <Chart chart={slide.chart} width={CHART_BOX.width} height={CHART_BOX.height} />
        <aside style={{ width: columns(9, 4).width, flexShrink: 0, display: "flex", flexDirection: "column", gap: space(4) }}>
          <AccentBar color="accent" />
          <Text path={["takeaway"]} edit={edit} style={typeStyle("heading")}>
            {slide.takeaway}
          </Text>
        </aside>
      </div>

      <SourceLine edit={edit}>{slide.source}</SourceLine>
    </ContentArea>
  );
}
