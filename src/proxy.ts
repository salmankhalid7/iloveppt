import { clerkMiddleware } from "@clerk/nextjs/server";

// Next.js 16 calls middleware "proxy". It only attaches Clerk's session to the
// request. Route protection is NOT done here (Clerk deprecated path matching):
// every page, route handler and server action that touches user data must call
// the helpers in src/lib/auth.ts (requireUserId, getOwnedDeck, ...).
export default clerkMiddleware();

export const config = {
  matcher: [
    // Skip Next.js internals and static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
