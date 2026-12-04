"use client";

import { useState } from "react";
import { SubmitButton } from "./SubmitButton";

/**
 * Two-step delete, confirmed in the page (not window.confirm, which browsers
 * can silently suppress — that made deletes do nothing). Submits `id`.
 */
export function ConfirmDeleteButton({
  id,
  name,
  action,
}: {
  id: string;
  /** What's being deleted, for screen readers, e.g. the deck title. */
  name: string;
  action: (formData: FormData) => void | Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const base = "rounded px-2 py-1 text-sm disabled:opacity-60";

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className={`${base} text-zinc-500 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950 dark:hover:text-red-300`}
        aria-label={`Delete ${name}`}
      >
        Delete
      </button>
    );
  }

  return (
    <form action={action} className="flex items-center gap-1" role="group" aria-label={`Confirm deleting ${name}`}>
      <input type="hidden" name="id" value={id} />
      <span className="text-sm text-red-700 dark:text-red-300">Delete permanently?</span>
      <SubmitButton
        pendingLabel="Deleting…"
        className={`${base} bg-red-600 font-medium text-white hover:bg-red-700`}
      >
        Yes, delete
      </SubmitButton>
      <button
        type="button"
        onClick={() => setConfirming(false)}
        className={`${base} text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800`}
      >
        Cancel
      </button>
    </form>
  );
}
