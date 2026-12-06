import "server-only";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { waitlist } from "@/db/schema";
import { track } from "@/lib/analytics";

export const WaitlistSchema = z.object({
  email: z.email("Enter a valid email address").max(254).transform((e) => e.trim().toLowerCase()),
  source: z.enum(["landing", "pricing", "gate"]).default("landing"),
});

/** Add an email to the waitlist. Joining twice is fine (and says nothing about who's on it). */
export async function joinWaitlist(input: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = WaitlistSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const inserted = await getDb()
    .insert(waitlist)
    .values(parsed.data)
    .onConflictDoNothing({ target: waitlist.email })
    .returning({ id: waitlist.id });
  if (inserted.length) await track("waitlist_joined", null, { source: parsed.data.source });
  return { ok: true };
}

/** Private beta (BETA_GATE=1): only invited waitlist emails, plus BETA_ALLOW (comma-separated emails), get in. */
export function betaGateOn(): boolean {
  return process.env.BETA_GATE === "1";
}

export async function hasBetaAccess(email: string | null | undefined): Promise<boolean> {
  if (!betaGateOn()) return true;
  if (!email) return false;
  const e = email.trim().toLowerCase();
  const allow = (process.env.BETA_ALLOW ?? "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (allow.includes(e)) return true;
  const [row] = await getDb()
    .select({ id: waitlist.id })
    .from(waitlist)
    .where(and(eq(sql`lower(${waitlist.email})`, e), isNotNull(waitlist.invitedAt)))
    .limit(1);
  return !!row;
}
