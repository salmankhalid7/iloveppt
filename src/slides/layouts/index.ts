import { AgendaLayout } from "./AgendaLayout";
import { BigStatLayout } from "./BigStatLayout";
import { ChartTakeawayLayout } from "./ChartTakeawayLayout";
import { ClosingAskLayout } from "./ClosingAskLayout";
import { MarketSizeLayout } from "./MarketSizeLayout";
import { PricingTiersLayout } from "./PricingTiersLayout";
import { ProblemSolutionLayout } from "./ProblemSolutionLayout";
import { ProcessStepsLayout } from "./ProcessStepsLayout";
import { QuoteLayout } from "./QuoteLayout";
import { SectionDividerLayout } from "./SectionDividerLayout";
import { StatementLayout } from "./StatementLayout";
import { ThreePointsLayout } from "./ThreePointsLayout";
import { TimelineLayout } from "./TimelineLayout";
import { TitleLayout } from "./TitleLayout";
import { TwoColumnCompareLayout } from "./TwoColumnCompareLayout";
import type { LayoutRegistry } from "./types";

/**
 * slide type → layout component (PLAN.md §6.4). Adding a slide type to the
 * schema without a layout here is a type error.
 */
export const LAYOUTS: LayoutRegistry = {
  title: TitleLayout,
  section_divider: SectionDividerLayout,
  statement: StatementLayout,
  big_stat: BigStatLayout,
  three_points: ThreePointsLayout,
  two_column_compare: TwoColumnCompareLayout,
  timeline: TimelineLayout,
  chart_takeaway: ChartTakeawayLayout,
  quote: QuoteLayout,
  closing_ask: ClosingAskLayout,
  agenda: AgendaLayout,
  problem_solution: ProblemSolutionLayout,
  process_steps: ProcessStepsLayout,
  market_size: MarketSizeLayout,
  pricing_tiers: PricingTiersLayout,
};
