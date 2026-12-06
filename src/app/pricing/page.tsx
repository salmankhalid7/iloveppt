import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { WaitlistForm } from "@/components/site/WaitlistForm";
import { PLANS, type PlanId } from "@/lib/plans";

export const metadata = { title: "Pricing", description: "Free to start. Pro $19/month. Cancel in one click." };

const EXTRAS: Record<PlanId, string[]> = {
  free: ["PDF export with a small credit line", "Number checking against your source", "AI text edits (fair use)"],
  pro: ["PowerPoint export, no watermark", "2 brand kits", "Unlimited AI text edits (fair use)"],
  business: ["Unlimited brand kits", "Client template import (coming soon)", "Priority exports"],
  agency: ["3 seats (coming soon)", "Client workspaces (coming soon)", "Everything in Business"],
};

export default function PricingPage() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-10 px-4 py-12 sm:px-6">
        <header className="flex max-w-2xl flex-col gap-3">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Simple pricing</h1>
          <p className="text-zinc-600 dark:text-zinc-400">
            Start free. Upgrade when you need PowerPoint files and your own brand. Text edits never cost credits.
          </p>
        </header>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(Object.keys(PLANS) as PlanId[]).map((id) => {
            const p = PLANS[id];
            const featured = id === "pro";
            return (
              <section
                key={id}
                aria-label={`${p.name} plan`}
                className={`flex flex-col gap-4 rounded-xl p-6 ring-1 ${featured ? "ring-2 ring-foreground" : "ring-zinc-200 dark:ring-zinc-800"}`}
              >
                <h2 className="font-semibold">{p.name}</h2>
                <p>
                  <span className="text-3xl font-semibold tabular-nums">${p.priceUsd}</span>
                  <span className="text-sm text-zinc-500">{p.priceUsd ? " / month" : ""}</span>
                </p>
                <ul className="flex flex-col gap-2 text-sm text-zinc-600 dark:text-zinc-400">
                  <li>{id === "free" ? `${p.decksPerMonth} AI decks a month` : `AI decks (fair use, ${p.decksPerMonth}/month)`}</li>
                  {EXTRAS[id].map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>

        <section className="grid gap-8 rounded-xl bg-zinc-50 p-6 sm:grid-cols-2 dark:bg-zinc-950">
          <div className="flex flex-col gap-3">
            <h2 className="font-semibold">Billing you can trust</h2>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-zinc-600 dark:text-zinc-400">
              <li>See the cost before any action that uses credits.</li>
              <li>No card needed to try it.</li>
              <li>An email three days before any charge.</li>
              <li>Cancel in one click in settings.</li>
            </ul>
          </div>
          <div className="flex flex-col gap-3">
            <h2 className="font-semibold">Paid plans open after the private beta</h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">Join the waitlist and we&apos;ll let you know first.</p>
            <WaitlistForm source="pricing" cta="Notify me" />
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
