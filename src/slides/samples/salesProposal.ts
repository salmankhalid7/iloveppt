import type { DeckContent } from "../schema";

// Fictional vendor, client and figures, written to show a sales proposal.
export const salesProposalDeck: DeckContent = {
  title: "Proposal for Meridian Clinics — patient scheduling",
  styleFamily: "consulting",
  slides: [
    {
      id: "s1",
      type: "title",
      title: "Fewer missed appointments for Meridian Clinics",
      subtitle: "Proposal for online booking and automatic reminders",
      presenter: "Clearbook partnerships team",
      date: "Dec 2026",
    },
    {
      id: "s2",
      type: "big_stat",
      title: "One in eight Meridian appointments is missed today",
      stat: { value: "12%", label: "of appointments missed, Jan–Oct 2026" },
      points: ["About 9,600 empty slots across six clinics", "Highest on Monday mornings"],
      source: "Meridian booking records shared for this proposal",
    },
    {
      id: "s3",
      type: "chart_takeaway",
      title: "Most missed appointments were booked by phone weeks ahead",
      chart: {
        kind: "pie",
        categories: ["Phone, 3+ weeks ahead", "Phone, under 3 weeks", "Walk-in rebook", "Online"],
        series: [{ name: "Missed appointments", values: [5200, 2400, 1300, 700] }],
        highlight: 0,
      },
      takeaway: "Reminders close to the date would reach most of these patients",
      source: "Meridian booking records, Jan–Oct 2026",
    },
    {
      id: "s4",
      type: "three_points",
      title: "Clearbook gives patients three easy ways to keep or move a booking",
      points: [
        { heading: "Online booking", body: "Patients choose a slot from any phone, any time" },
        { heading: "Smart reminders", body: "Text and email at seven days and one day" },
        { heading: "One-tap rebooking", body: "Free slots offered back to the waiting list" },
      ],
    },
    {
      id: "s5",
      type: "quote",
      quote: "Our front desk stopped spending mornings calling patients who weren't coming.",
      attribution: { name: "Practice manager", role: "Clearbook customer, 4 clinics" },
    },
    {
      id: "s6",
      type: "two_column_compare",
      title: "Two options, depending on how fast Meridian wants to move",
      left: {
        label: "Essentials",
        points: ["Reminders and rebooking", "Live in four weeks", "$1,800 per clinic per year"],
      },
      right: {
        label: "Complete",
        points: ["Essentials plus online booking", "Live in eight weeks", "$2,900 per clinic per year"],
      },
    },
    {
      id: "s7",
      type: "big_stat",
      title: "Complete pays for itself within the first five months",
      stat: { value: "4.6×", label: "first-year return on Complete" },
      points: ["Assumes missed visits fall from 12% to 7%", "Valued at Meridian's average visit fee"],
      source: "Clearbook estimate using Meridian's 2026 volumes",
    },
    {
      id: "s8",
      type: "timeline",
      title: "All six clinics live within eight weeks of signing",
      steps: [
        { label: "Week 1", heading: "Kick-off", body: "Connect to Meridian's calendar system" },
        { label: "Week 3", heading: "First clinic live", body: "Staff training on site" },
        { label: "Week 8", heading: "All clinics live", body: "Reminders and online booking everywhere" },
      ],
    },
    {
      id: "s9",
      type: "closing_ask",
      title: "Sign by 31 January to go live before the spring rush",
      points: ["Complete plan, six clinics", "$17,400 first-year total", "Cancel any time after year one"],
      contact: "partnerships@clearbook.example",
    },
  ],
};
