import "server-only";
import { and, eq, gte, sum } from "drizzle-orm";
import { getDb } from "@/db";
import { usageEvents, users } from "@/db/schema";

/**
 * Plans and limits (PLAN.md §9, a hypothesis to check during demand testing:
 * change the numbers here). The plan lives on users.plan; Phase 6 billing
 * webhooks will keep it in sync with the subscription.
 *
 * Deck credits are a ledger in usage_events (action "deck_generation"):
 * +1 when a generation starts, -1 if it fails, so deleting a deck doesn't
 * give a credit back and a failed one doesn't cost one.
 */

export const PLAN_IDS = ["free", "pro", "business", "agency"] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export interface Plan {
  name: string;
  priceUsd: number;
  /** AI deck generations per calendar month (UTC). */
  decksPerMonth: number;
  pptx: boolean;
  watermark: boolean;
  brandKits: number;
  sourceGrounding: boolean;
}

export const PLANS: Record<PlanId, Plan> = {
  free: { name: "Free", priceUsd: 0, decksPerMonth: 3, pptx: false, watermark: true, brandKits: 0, sourceGrounding: true },
  // "Unlimited (fair use)": a high monthly cap stops abuse without bothering real users.
  pro: { name: "Pro", priceUsd: 19, decksPerMonth: 100, pptx: true, watermark: false, brandKits: 2, sourceGrounding: true },
  business: { name: "Business", priceUsd: 39, decksPerMonth: 200, pptx: true, watermark: false, brandKits: Infinity, sourceGrounding: true },
  agency: { name: "Agency", priceUsd: 79, decksPerMonth: 500, pptx: true, watermark: false, brandKits: Infinity, sourceGrounding: true },
};

export const planOf = (id: string | null | undefined): PlanId => ((PLAN_IDS as readonly string[]).includes(id ?? "") ? (id as PlanId) : "free");

export const DECK_CREDIT_ACTION = "deck_generation";

export function monthStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export function nextMonthStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

export interface Allowance {
  plan: PlanId;
  used: number;
  limit: number;
  remaining: number;
  resetsAt: string;
}

/** Session-free: the caller has the user id from a session or a job. */
export async function allowanceFor(userId: string, now = new Date()): Promise<Allowance> {
  const db = getDb();
  const [[user], [row]] = await Promise.all([
    db.select({ plan: users.plan }).from(users).where(eq(users.id, userId)).limit(1),
    db
      .select({ used: sum(usageEvents.credits) })
      .from(usageEvents)
      .where(and(eq(usageEvents.userId, userId), eq(usageEvents.action, DECK_CREDIT_ACTION), gte(usageEvents.createdAt, monthStart(now)))),
  ]);
  const plan = planOf(user?.plan);
  const used = Math.max(0, Number(row?.used ?? 0));
  const limit = PLANS[plan].decksPerMonth;
  return { plan, used, limit, remaining: Math.max(0, limit - used), resetsAt: nextMonthStart(now).toISOString() };
}

/** Charge (+1) or refund (-1) one deck credit. */
export async function recordDeckCredit(userId: string, credits: 1 | -1): Promise<void> {
  await getDb().insert(usageEvents).values({ userId, action: DECK_CREDIT_ACTION, credits, model: "-", outcome: credits > 0 ? "ok" : "refund" });
}

export async function planFor(userId: string): Promise<PlanId> {
  const [user] = await getDb().select({ plan: users.plan }).from(users).where(eq(users.id, userId)).limit(1);
  return planOf(user?.plan);
}

/** The signed-in user's allowance (pages and forms). */
export async function getOwnedAllowance(): Promise<Allowance> {
  const { requireUserId } = await import("@/lib/auth");
  return allowanceFor(await requireUserId());
}
