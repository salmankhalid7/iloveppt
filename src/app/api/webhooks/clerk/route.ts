import { verifyWebhook } from "@clerk/nextjs/webhooks";
import { track } from "@/lib/analytics";
import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { clerkUserPayload, primaryEmail } from "@/lib/clerk-user";
import { logoKeysFor } from "@/lib/brandStore";
import { deleteStoredFiles, exportKeysFor } from "@/lib/exportFiles";

// Clerk → users table sync. Register in the Clerk dashboard:
//   URL:    https://iloveppt.app/api/webhooks/clerk
//   Events: user.created, user.updated, user.deleted
// Signing secret goes in CLERK_WEBHOOK_SIGNING_SECRET.
export async function POST(req: NextRequest) {
  let evt;
  try {
    evt = await verifyWebhook(req);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  const db = getDb();

  switch (evt.type) {
    case "user.created":
    case "user.updated": {
      const parsed = clerkUserPayload.safeParse(evt.data);
      if (!parsed.success) return new Response("Bad payload", { status: 400 });
      const email = primaryEmail(parsed.data);
      await db
        .insert(users)
        .values({ id: parsed.data.id, email })
        .onConflictDoUpdate({ target: users.id, set: { email } });
      if (evt.type === "user.created") await track("signup", parsed.data.id);
      break;
    }
    case "user.deleted": {
      // Decks, sources and exports cascade-delete with the user; exported
      // files live in storage, so remove those too (data is really deleted).
      if (evt.data.id) {
        const files = [...(await exportKeysFor(evt.data.id)), ...(await logoKeysFor(evt.data.id))];
        await db.delete(users).where(eq(users.id, evt.data.id));
        await deleteStoredFiles(files);
      }
      break;
    }
  }

  return new Response("ok");
}
