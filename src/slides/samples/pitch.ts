import type { DeckContent } from "../schema";

// Fictional company and figures, written to show a seed-stage pitch.
export const pitchDeck: DeckContent = {
  title: "Kestrel — seed pitch",
  styleFamily: "editorial_dark",
  slides: [
    {
      id: "p1",
      type: "title",
      title: "Kestrel: field service without the idle time",
      subtitle: "Seed round, December 2026",
      presenter: "Kestrel founding team",
      date: "Dec 2026",
    },
    {
      id: "p2",
      type: "statement",
      title: "Field technicians spend half their day waiting, not working",
      support: "Driving to the wrong job, missing parts, or sitting on hold with dispatch.",
      source: "Kestrel survey of 410 technicians, 2026",
    },
    {
      id: "p3",
      type: "big_stat",
      title: "Idle time costs a mid-sized utility $9M a year",
      stat: { value: "$9M", label: "lost each year per 500 technicians" },
      points: ["Based on 3.8 idle hours per technician per day", "Before overtime and missed customer appointments"],
      source: "Kestrel analysis of three utility customers",
    },
    {
      id: "p4",
      type: "three_points",
      title: "Kestrel removes the three biggest causes of waiting",
      points: [
        { heading: "Smart dispatch", body: "Jobs routed by skill, location and parts on the truck" },
        { heading: "Parts ready", body: "Stock checked and reserved before the technician leaves" },
        { heading: "Live schedule", body: "Customers, dispatchers and crews see the same plan" },
      ],
    },
    {
      id: "p5",
      type: "chart_takeaway",
      title: "Annual recurring revenue tripled after the self-serve launch",
      chart: {
        kind: "column",
        categories: ["Q1", "Q2", "Q3", "Q4"],
        series: [{ name: "ARR", values: [0.4, 0.6, 0.9, 1.3] }],
        unit: "$M",
        highlight: 3,
      },
      takeaway: "Self-serve teams now bring in 60% of new revenue",
      source: "Kestrel billing data, 2026",
    },
    {
      id: "p6",
      type: "quote",
      quote: "We stopped arguing about the schedule because everyone finally sees the same one.",
      attribution: { name: "Head of field operations", role: "Regional water utility" },
    },
    {
      id: "p7",
      type: "two_column_compare",
      title: "Legacy tools plan the day once; Kestrel replans it every minute",
      left: {
        label: "Legacy dispatch",
        points: ["Schedule fixed at 7 a.m.", "Parts checked on site", "Status updates by phone"],
      },
      right: {
        label: "Kestrel",
        points: ["Schedule updates as jobs change", "Parts reserved before departure", "Live status for every job"],
      },
    },
    {
      id: "p8",
      type: "big_stat",
      title: "Customers cut technician idle time by 52% in their first quarter",
      stat: { value: "52%", label: "less idle time per technician" },
      points: ["Median across 14 customers after 90 days"],
      source: "Kestrel customer data, Q3 2026",
    },
    {
      id: "p9",
      type: "timeline",
      title: "The seed round takes us to break-even in eighteen months",
      steps: [
        { label: "Q1 2027", heading: "Two engineers", body: "Ship mobile offline mode" },
        { label: "Q3 2027", heading: "50 customers", body: "Partner channel with installers" },
        { label: "Q1 2028", heading: "Gas and telecom", body: "Templates for two new industries" },
        { label: "Q2 2028", heading: "Break-even", body: "Revenue covers all running costs" },
      ],
    },
    {
      id: "p11",
      type: "market_size",
      title: "Utilities alone spend $4.1B a year on field service software",
      tiers: [
        { value: "$4.1B", label: "Total market", detail: "Field service software for utilities worldwide" },
        { value: "$1.2B", label: "Serviceable market", detail: "Mid-sized utilities in North America and Europe" },
        { value: "$90M", label: "Obtainable by 2030", detail: "Three percent of the serviceable market" },
      ],
      source: "Kestrel market model, 2026",
    },
    {
      id: "p12",
      type: "pricing_tiers",
      title: "Pricing scales with the size of the field team",
      tiers: [
        { name: "Team", price: "$29", period: "per technician", features: ["Smart dispatch", "Mobile job cards"] },
        { name: "Utility", price: "$49", period: "per technician", features: ["Everything in Team", "Parts reservation", "Live schedule"] },
        { name: "Enterprise", price: "Custom", features: ["Everything in Utility", "Single sign-on", "Dedicated support"] },
      ],
      highlight: 1,
    },
    {
      id: "p10",
      type: "closing_ask",
      title: "We're raising $2M to reach fifty customers",
      points: ["18 months of runway", "Two senior engineers", "First sales hire"],
      contact: "founders@kestrel.example",
    },
  ],
};
