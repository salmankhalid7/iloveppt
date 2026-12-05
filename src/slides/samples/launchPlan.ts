import type { DeckContent } from "../schema";

// Fictional company and figures, written to show a product launch plan.
export const launchPlanDeck: DeckContent = {
  title: "Tandem Pay — launch plan",
  styleFamily: "bold_startup",
  slides: [
    {
      id: "t1",
      type: "title",
      title: "Tandem Pay launches in March",
      subtitle: "Split bills with housemates without chasing anyone for money",
      presenter: "Tandem launch team",
      date: "Jan 2027",
    },
    {
      id: "t2",
      type: "statement",
      variant: "emphasis",
      title: "Shared homes lose hours every month settling who owes what",
      support: "Rent, energy, internet and the weekly shop, tracked in group chats and spreadsheets.",
      source: "Tandem interviews with 60 shared households",
    },
    {
      id: "t3",
      type: "quote",
      quote: "I spend more time chasing my housemates for money than actually paying the bills",
      attribution: { name: "Priya", role: "Beta user, four-person house" },
    },
    {
      id: "t4",
      type: "big_stat",
      title: "Beta households settled their bills much faster with Tandem",
      stat: { value: "3 days", label: "average time to settle, down from 19" },
      source: "Tandem beta, 212 households, Oct to Dec 2026",
    },
    {
      id: "t5",
      type: "three_points",
      title: "The launch rests on three simple promises",
      points: [
        { heading: "One balance", body: "Everyone sees what they owe in one place" },
        { heading: "Auto split", body: "Bills split by room size or equally, your choice" },
        { heading: "Gentle nudges", body: "Reminders go out so nobody has to ask" },
      ],
    },
    {
      id: "t6",
      type: "chart_takeaway",
      title: "Most beta sign-ups came from friends inviting their housemates",
      chart: {
        kind: "bar",
        categories: ["Housemate invite", "App store", "Social ads", "Student unions"],
        series: [{ name: "Share of sign-ups", values: [58, 17, 14, 11] }],
        unit: "%",
        highlight: 0,
      },
      takeaway: "Launch budget goes to referral rewards, not paid ads",
      source: "Tandem beta sign-up data",
    },
    {
      id: "t7",
      type: "timeline",
      title: "Launch runs in four steps from waitlist to public release",
      steps: [
        { label: "Feb 3", heading: "Waitlist opens", body: "Referral rewards switched on" },
        { label: "Feb 17", heading: "Campus pilots", body: "Three universities, halls first" },
        { label: "Mar 2", heading: "Public launch", body: "iOS and Android in the UK" },
        { label: "Apr", heading: "Review", body: "Retention and referral rate checked" },
      ],
    },
    {
      id: "t9",
      type: "problem_solution",
      title: "Tandem turns money chats into one shared balance",
      problem: { label: "The problem", text: "Housemates track shared bills in group chats and nobody knows who is behind" },
      solution: { label: "Our answer", text: "One balance for the whole house, settled in a tap" },
    },
    {
      id: "t8",
      type: "closing_ask",
      title: "Join the launch team for the campus pilots",
      points: ["Pick a university to lead", "Two days a week in February", "Report back by March 1"],
      contact: "launch@tandem.example",
    },
  ],
};
