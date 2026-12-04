import type { DeckContent } from "../schema";

// Fictional client and figures, written to show a consulting findings report.
export const consultingReportDeck: DeckContent = {
  title: "Larkspur Logistics — warehouse cost review",
  styleFamily: "consulting",
  slides: [
    {
      id: "c1",
      type: "title",
      title: "Warehouse cost review: findings and next steps",
      subtitle: "Prepared for Larkspur Logistics leadership",
      presenter: "Operations practice",
      date: "Nov 2026",
    },
    {
      id: "c2",
      type: "statement",
      title: "Larkspur can cut warehouse costs by 18% without closing a site",
      support: "Most of the savings come from labour planning and slow-moving stock, not rent.",
      source: "Review of FY2026 cost data, all four sites",
    },
    {
      id: "c3",
      type: "section_divider",
      kicker: "Part 1",
      title: "Where the money goes today",
    },
    {
      id: "c4",
      type: "chart_takeaway",
      title: "Labour is the largest cost and the one growing fastest",
      chart: {
        kind: "bar",
        categories: ["Labour", "Rent", "Equipment", "Utilities", "Other"],
        series: [{ name: "FY2026 cost", values: [14.2, 6.8, 3.1, 1.9, 1.2] }],
        unit: "$M",
        highlight: 0,
      },
      takeaway: "Labour is half of all warehouse spend, up 11% on last year",
      source: "Larkspur general ledger, FY2026",
    },
    {
      id: "c5",
      type: "big_stat",
      title: "A third of shift hours are scheduled when no orders are waiting",
      stat: { value: "34%", label: "of paid shift hours with no open orders" },
      points: ["Peaks on Monday mornings and after holidays", "Same pattern at all four sites"],
      source: "Shift logs matched to order timestamps, Jan–Sep 2026",
    },
    {
      id: "c6",
      type: "chart_takeaway",
      title: "Slow-moving stock has doubled since 2023",
      chart: {
        kind: "line",
        categories: ["2023", "2024", "2025", "2026"],
        series: [
          { name: "Slow-moving stock", values: [2.1, 2.8, 3.6, 4.3] },
          { name: "Total stock", values: [9.8, 10.4, 10.9, 11.2] },
        ],
        unit: "$M",
      },
      takeaway: "Slow movers now tie up 38% of stock value and floor space",
      source: "Inventory snapshots, year end",
    },
    {
      id: "c7",
      type: "section_divider",
      kicker: "Part 2",
      title: "What we recommend",
    },
    {
      id: "c8",
      type: "three_points",
      title: "Three changes deliver most of the 18% saving",
      points: [
        { heading: "Demand-based shifts", body: "Plan labour from forecast orders, not fixed rotas" },
        { heading: "Clear slow stock", body: "Return, discount or write off items idle over a year" },
        { heading: "Shared equipment", body: "Pool forklifts across the two Riverside sites" },
      ],
    },
    {
      id: "c9",
      type: "two_column_compare",
      title: "Demand-based shifts match staff to the work that's actually waiting",
      left: {
        label: "Fixed rota",
        points: ["Same headcount every weekday", "Overtime covers peaks", "Idle hours not tracked"],
      },
      right: {
        label: "Demand-based",
        points: ["Headcount set from order forecast", "Flexible pool covers peaks", "Idle hours reported weekly"],
      },
    },
    {
      id: "c10",
      type: "timeline",
      title: "Savings start within one quarter and reach full rate in a year",
      steps: [
        { label: "Month 1", heading: "Pilot at Riverside", body: "Demand-based shifts on one site" },
        { label: "Month 3", heading: "Stock clearance", body: "First 40% of slow movers cleared" },
        { label: "Month 6", heading: "All four sites", body: "New shift planning everywhere" },
        { label: "Month 12", heading: "18% run-rate saving", body: "About $4.9M a year" },
      ],
    },
    {
      id: "c11",
      type: "closing_ask",
      title: "We ask for approval to start the Riverside pilot in January",
      points: ["Eight-week pilot", "No new systems needed", "Weekly progress review"],
      contact: "operations-practice@example.com",
    },
  ],
};
