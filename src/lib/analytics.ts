import "server-only";
import { getDb } from "@/db";
import { analyticsEvents } from "@/db/schema";

/** Funnel events (PLAN.md Phase 6). Keep props free of personal data. */
export type AnalyticsEvent = "signup" | "waitlist_joined" | "deck_generated" | "deck_from_sample" | "export_done" | "plan_changed";

/** Record an event. Never throws: analytics must not break the product. */
export async function track(name: AnalyticsEvent, userId: string | null, props?: Record<string, string | number | boolean>): Promise<void> {
  try {
    await getDb().insert(analyticsEvents).values({ name, userId, props: props ?? null });
  } catch (err) {
    console.error("analytics insert failed", err);
  }
}
