import "server-only";
import { currentUser } from "@clerk/nextjs/server";
import { hasBetaAccess } from "@/lib/waitlist";

export class BetaAccessError extends Error {
  constructor() {
    super("iloveppt is in private beta. You're on the waitlist and we'll email you when your invite is ready.");
    this.name = "BetaAccessError";
  }
}

/** The signed-in user's beta access (always true when BETA_GATE is off). */
export async function signedInHasBetaAccess(): Promise<boolean> {
  const user = await currentUser();
  return hasBetaAccess(user?.primaryEmailAddress?.emailAddress);
}

/** Throws a user-facing error while the private beta gate is on and the user isn't invited. */
export async function requireBetaAccess(): Promise<void> {
  if (!(await signedInHasBetaAccess())) throw new BetaAccessError();
}
