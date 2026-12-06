import { Suspense } from "react";
import Link from "next/link";
import { and, count, eq, gte } from "drizzle-orm";
import { getDb } from "@/db";
import { brandKits, exportsTable, usageEvents } from "@/db/schema";
import { requireUserId } from "@/lib/auth";
import { allowanceFor, monthStart, PLANS } from "@/lib/plans";

export const metadata = { title: "Usage" };

export default function UsagePage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <Link href="/dashboard" className="text-sm text-zinc-500 hover:underline">
        ← All decks
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Usage</h1>
      <Suspense fallback={<p className="text-zinc-500">Loading…</p>}>
        <Usage />
      </Suspense>
    </div>
  );
}

async function Usage() {
  const userId = await requireUserId();
  const since = monthStart();
  const db = getDb();
  const [allowance, [edits], [exportsDone], [kits]] = await Promise.all([
    allowanceFor(userId),
    db.select({ n: count() }).from(usageEvents).where(and(eq(usageEvents.userId, userId), eq(usageEvents.action, "scoped_edit"), gte(usageEvents.createdAt, since))),
    db.select({ n: count() }).from(exportsTable).where(and(eq(exportsTable.userId, userId), eq(exportsTable.status, "done"), gte(exportsTable.createdAt, since))),
    db.select({ n: count() }).from(brandKits).where(eq(brandKits.userId, userId)),
  ]);
  const plan = PLANS[allowance.plan];
  const pct = Math.min(100, Math.round((allowance.used / allowance.limit) * 100));
  const resets = new Date(allowance.resetsAt).toLocaleDateString("en", { month: "long", day: "numeric", timeZone: "UTC" });
  const row = "flex items-center justify-between border-b border-zinc-200 py-3 text-sm dark:border-zinc-800";

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-5 dark:border-zinc-800">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">{plan.name} plan</h2>
          <Link href="/pricing" className="text-sm underline-offset-4 hover:underline">
            {allowance.plan === "free" ? "Upgrade" : "Plans"}
          </Link>
        </div>
        <div className="flex items-baseline justify-between text-sm">
          <span>AI decks this month</span>
          <span className="tabular-nums">
            {allowance.used} of {allowance.limit}
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800" role="progressbar" aria-valuenow={allowance.used} aria-valuemin={0} aria-valuemax={allowance.limit} aria-label="AI decks used">
          <div className={`h-full ${pct >= 100 ? "bg-red-600" : pct >= 67 ? "bg-amber-500" : "bg-foreground"}`} style={{ width: `${pct}%` }} />
        </div>
        <p className="text-xs text-zinc-500">Resets on {resets}. A deck that fails to generate doesn&apos;t count.</p>
      </section>

      <section>
        <h2 className="mb-1 font-medium">This month</h2>
        <div className={row}>
          <span>AI text edits</span>
          <span className="tabular-nums">{edits.n} (free, fair use)</span>
        </div>
        <div className={row}>
          <span>Exports</span>
          <span className="tabular-nums">{exportsDone.n}</span>
        </div>
        <div className={row}>
          <span>PowerPoint export</span>
          <span>{plan.pptx ? "Included" : "Pro and above"}</span>
        </div>
        <div className={row}>
          <span>Brand kits</span>
          <span className="tabular-nums">
            {kits.n} of {Number.isFinite(plan.brandKits) ? plan.brandKits : "unlimited"}
          </span>
        </div>
        <div className={row}>
          <span>Watermark on exports</span>
          <span>{plan.watermark ? "Yes" : "No"}</span>
        </div>
      </section>
    </div>
  );
}
