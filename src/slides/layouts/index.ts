import { BigStatLayout } from "./BigStatLayout";
import { PlaceholderLayout } from "./Placeholder";
import { SectionDividerLayout } from "./SectionDividerLayout";
import { StatementLayout } from "./StatementLayout";
import { ThreePointsLayout } from "./ThreePointsLayout";
import { TitleLayout } from "./TitleLayout";
import type { LayoutRegistry } from "./types";

/**
 * slide type → layout component. Replace each placeholder as its layout is
 * built (PLAN.md §6.4). Adding a slide type to the schema without a layout
 * here is a type error.
 */
export const LAYOUTS: LayoutRegistry = {
  title: TitleLayout,
  section_divider: SectionDividerLayout,
  statement: StatementLayout,
  big_stat: BigStatLayout,
  three_points: ThreePointsLayout,
  two_column_compare: PlaceholderLayout,
  timeline: PlaceholderLayout,
  chart_takeaway: PlaceholderLayout,
  quote: PlaceholderLayout,
  closing_ask: PlaceholderLayout,
};
