/**
 * Set a user's plan by email or Clerk user id (until billing is connected):
 *   npm run plan:set -- you@example.com pro
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq, or } from "drizzle-orm";

async function main() {
  const [who, plan] = process.argv.slice(2);
  const { PLAN_IDS } = await import("@/lib/plans");
  if (!who || !(PLAN_IDS as readonly string[]).includes(plan)) {
    console.error(`Usage: npm run plan:set -- <email or user id> <${PLAN_IDS.join("|")}>`);
    process.exit(1);
  }
  const { getDb } = await import("@/db");
  const { users } = await import("@/db/schema");
  const rows = await getDb().update(users).set({ plan }).where(or(eq(users.email, who), eq(users.id, who))).returning({ id: users.id });
  console.log(rows.length ? `Set ${rows.length} user(s) to ${plan}.` : "No user with that email or id.");
}
main();
