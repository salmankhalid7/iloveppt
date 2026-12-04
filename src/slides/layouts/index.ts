import { PlaceholderLayout } from "./Placeholder";
import type { LayoutRegistry } from "./types";

/**
 * slide type → layout component. Replace each placeholder as its layout is
 * built (PLAN.md §6.4). Adding a slide type to the schema without a layout
 * here is a type error.
 */
export const LAYOUTS: LayoutRegistry = {
  title: PlaceholderLayout,
  section_divider: PlaceholderLayout,
  statement: PlaceholderLayout,
  big_stat: PlaceholderLayout,
  three_points: PlaceholderLayout,
  two_column_compare: PlaceholderLayout,
  timeline: PlaceholderLayout,
  chart_takeaway: PlaceholderLayout,
  quote: PlaceholderLayout,
  closing_ask: PlaceholderLayout,
};
