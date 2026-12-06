"use client";

import { useActionState } from "react";
import { joinWaitlistAction, type WaitlistState } from "@/app/waitlistActions";

export function WaitlistForm({ source = "landing", cta = "Join the waitlist" }: { source?: "landing" | "pricing" | "gate"; cta?: string }) {
  const [state, action, pending] = useActionState<WaitlistState, FormData>(joinWaitlistAction, {});
  if (state.ok) {
    return (
      <p role="status" className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-900 dark:bg-green-950 dark:text-green-200">
        You&apos;re on the list. We&apos;ll email you when your invite is ready.
      </p>
    );
  }
  return (
    <form action={action} className="flex w-full max-w-md flex-col gap-2 sm:flex-row">
      <input type="hidden" name="source" value={source} />
      {/* Bots fill every field; people never see this one. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      <label htmlFor={`waitlist-${source}`} className="sr-only">
        Work email
      </label>
      <input
        id={`waitlist-${source}`}
        type="email"
        name="email"
        required
        maxLength={254}
        placeholder="you@company.com"
        className="min-w-0 flex-1 rounded-full border border-zinc-300 bg-transparent px-4 py-2.5 text-sm dark:border-zinc-700"
      />
      <button type="submit" disabled={pending} className="rounded-full bg-foreground px-5 py-2.5 text-sm font-medium text-background disabled:opacity-60">
        {pending ? "Joining…" : cta}
      </button>
      {state.error && (
        <p role="alert" className="text-sm text-red-700 sm:basis-full dark:text-red-300">
          {state.error}
        </p>
      )}
    </form>
  );
}
