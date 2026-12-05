import "server-only";
import { and, count, eq, gt } from "drizzle-orm";
import { getDb } from "@/db";
import { usageEvents } from "@/db/schema";

/**
 * Per-user rate limit for AI actions (PLAN.md §10: "simple Postgres counter
 * at first"), counted from usage_events, where every AI call is logged anyway.
 */
export async function withinRateLimit(userId: string, action: string, max: number, windowMs: number, now = new Date()): Promise<boolean> {
  const since = new Date(now.getTime() - windowMs);
  const [{ n }] = await getDb()
    .select({ n: count() })
    .from(usageEvents)
    .where(and(eq(usageEvents.userId, userId), eq(usageEvents.action, action), gt(usageEvents.createdAt, since)));
  return n < max;
}
