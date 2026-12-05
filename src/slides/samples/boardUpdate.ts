import type { DeckContent } from "../schema";

// Fictional company and figures, written to show a quarterly board update.
export const boardUpdateDeck: DeckContent = {
  title: "Halden Analytics — Q3 board update",
  styleFamily: "minimal_swiss",
  slides: [
    {
      id: "h1",
      type: "title",
      title: "Q3 board update",
      subtitle: "Halden Analytics, quarter ending 30 September 2026",
      presenter: "Finance and product leads",
      date: "Oct 2026",
    },
    {
      id: "h10",
      type: "agenda",
      title: "What we'll cover",
      items: [
        { heading: "Growth", detail: "Revenue, retention and the quarter's biggest wins" },
        { heading: "Where we fell short", detail: "Enterprise deals and why they slipped" },
        { heading: "The plan", detail: "What changes before year end" },
        { heading: "Our ask", detail: "Two hires for the board to approve" },
      ],
    },
    {
      id: "h2",
      type: "big_stat",
      title: "Net revenue retention reached a new high this quarter",
      stat: { value: "121%", label: "net revenue retention, trailing twelve months" },
      points: ["Up from 112% a year ago", "Driven by seat expansion in the top 40 accounts"],
      source: "Halden billing data, Q3 2026",
    },
    {
      id: "h3",
      type: "chart_takeaway",
      title: "Annual recurring revenue grew every quarter this year",
      chart: {
        kind: "column",
        categories: ["Q4 25", "Q1 26", "Q2 26", "Q3 26"],
        series: [{ name: "ARR", values: [8.1, 9.0, 10.2, 11.6] }],
        unit: "$M",
        highlight: 3,
      },
      takeaway: "Q3 added $1.4M of ARR, the largest quarterly gain so far",
      source: "Halden billing data",
    },
    {
      id: "h4",
      type: "section_divider",
      kicker: "Part 2",
      title: "Where we fell short",
    },
    {
      id: "h5",
      type: "two_column_compare",
      title: "Enterprise deals took longer to close than we planned",
      left: { label: "Plan", points: ["Average sales cycle of 70 days", "Six enterprise deals closed", "One security review per deal"] },
      right: { label: "Actual", points: ["Average sales cycle of 104 days", "Four enterprise deals closed", "Two to three reviews per deal"] },
      source: "Halden CRM, Q3 2026",
    },
    {
      id: "h6",
      type: "three_points",
      title: "Three changes should shorten the enterprise cycle",
      points: [
        { heading: "Security pack", body: "Answers to the usual review questions before they are asked" },
        { heading: "Pilot pricing", body: "A fixed-price pilot that turns into the annual plan" },
        { heading: "Named engineer", body: "One solutions engineer per deal from the first call" },
      ],
    },
    {
      id: "h7",
      type: "timeline",
      title: "The changes roll out before the year-end buying season",
      steps: [
        { label: "Oct", heading: "Security pack", body: "Published and shared with every open deal" },
        { label: "Nov", heading: "Pilot pricing", body: "Offered to new enterprise prospects" },
        { label: "Dec", heading: "Review", body: "Cycle length measured against Q3" },
      ],
    },
    {
      id: "h8",
      type: "statement",
      title: "We expect Q4 to be the first quarter above $13M ARR",
      support: "Assuming four enterprise deals close and retention holds at current levels.",
    },
    {
      id: "h11",
      type: "process_steps",
      title: "New enterprise deals will follow a four-step path",
      steps: [
        { heading: "Discovery call", body: "Solutions engineer joins from the first meeting" },
        { heading: "Security pack", body: "Sent before the customer asks for it" },
        { heading: "Fixed-price pilot", body: "Six weeks with clear success measures" },
        { heading: "Annual plan", body: "Pilot price credited against the first year" },
      ],
    },
    {
      id: "h9",
      type: "closing_ask",
      title: "We ask the board to approve two more solutions engineers",
      points: ["Hiring starts in November", "Budget fits within the current plan", "Reviewed again at the Q4 meeting"],
      contact: "finance@halden.example",
    },
  ],
};
