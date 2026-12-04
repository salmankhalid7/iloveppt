import type { Slide } from "./schema";

/** One valid example of every slide type. Used by tests and the /demo gallery. */
export const SAMPLE_SLIDES: Slide[] = [
  { id: "s1", type: "title", title: "Field service, without the idle time", subtitle: "Board update, Q3 2026", presenter: "Ayesha Khan", date: "Dec 2026" },
  { id: "s2", type: "section_divider", title: "Where we are today", kicker: "Part 1" },
  { id: "s3", type: "statement", title: "Technicians spend half their day waiting, not working" },
  {
    id: "s4",
    type: "big_stat",
    title: "Customers cut technician idle time by 52% in their first quarter",
    stat: { value: "52%", label: "less idle time per technician" },
    points: ["Measured across 140 utility companies over 90 days"],
    source: "Customer data, Q3 2026",
  },
  {
    id: "s5",
    type: "three_points",
    title: "Three changes drive most of the savings",
    points: [
      { heading: "Smarter dispatch", body: "Jobs routed by skill and distance" },
      { heading: "Parts ready", body: "Stock checked before the truck leaves" },
      { heading: "Live updates", body: "Customers see arrival times in real time" },
    ],
  },
  {
    id: "s6",
    type: "two_column_compare",
    title: "Our approach removes the manual steps competitors keep",
    left: { label: "Today", points: ["Paper job sheets", "Phone dispatch"] },
    right: { label: "With us", points: ["Mobile job cards", "Automatic dispatch"] },
  },
  {
    id: "s7",
    type: "timeline",
    title: "We reach break-even within eighteen months",
    steps: [
      { label: "Q1 2027", heading: "Pilot" },
      { label: "Q3 2027", heading: "Ten customers" },
      { label: "Q2 2028", heading: "Break-even", body: "Revenue covers all running costs" },
    ],
  },
  {
    id: "s8",
    type: "chart_takeaway",
    title: "Revenue tripled after the self-serve launch",
    chart: {
      kind: "column",
      categories: ["2024", "2025", "2026"],
      series: [{ name: "Revenue", values: [1.2, 1.9, 3.6] }],
      unit: "$M",
      highlight: 2,
    },
    takeaway: "Self-serve now brings in two thirds of new revenue",
  },
  {
    id: "s9",
    type: "quote",
    quote: "We stopped arguing about the schedule because everyone sees the same one.",
    attribution: { name: "Operations lead", role: "Regional utility" },
  },
  {
    id: "s10",
    type: "closing_ask",
    title: "We're raising $2M to reach fifty customers",
    points: ["18 months of runway", "Two senior engineers"],
    contact: "founders@example.com",
  },
  {
    id: "s11",
    type: "chart_takeaway",
    title: "Dispatch delays fell fastest in the largest regions",
    chart: {
      kind: "bar",
      categories: ["North", "Central", "South", "East", "West"],
      series: [{ name: "Delay cut", values: [41, 36, 28, 22, 17] }],
      unit: "%",
      highlight: 0,
    },
    takeaway: "Regions with the most technicians gained the most",
  },
  {
    id: "s12",
    type: "chart_takeaway",
    title: "Weekly active technicians grew every month this year",
    chart: {
      kind: "line",
      categories: ["Jan", "Feb", "Mar", "Apr", "May", "Jun"],
      series: [
        { name: "Customers", values: [820, 940, 1100, 1260, 1480, 1710] },
        { name: "Pilot", values: [300, 330, 390, 420, 480, 560] },
      ],
    },
    takeaway: "Growth held after the pilot ended",
  },
  {
    id: "s13",
    type: "chart_takeaway",
    title: "Most revenue now comes from self-serve sign-ups",
    chart: {
      kind: "pie",
      categories: ["Self-serve", "Sales-led", "Partners"],
      series: [{ name: "Revenue", values: [2.4, 0.9, 0.3] }],
      unit: "$M",
      highlight: 0,
    },
    takeaway: "Sales can focus on the twenty largest accounts",
  },
  {
    id: "s14",
    type: "three_points",
    title: "Three changes deliver most of the saving within a year",
    points: [
      { heading: "Plan shifts from demand", body: "Set daily headcount from the order forecast instead of fixed weekly rotas" },
      { heading: "Clear slow-moving stock", body: "Return, discount or write off items that have not moved for a year" },
      { heading: "Share equipment between sites", body: "Pool forklifts across the two Riverside warehouses to cut idle hours" },
    ],
  },
  {
    id: "s15",
    type: "statement",
    variant: "emphasis",
    title: "Most of the saving needs no new systems",
    support: "Planning and stock decisions change; the software stays the same.",
  },
];
