"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

/** Form submit button that disables itself while the server action runs. */
export function SubmitButton({
  children,
  pendingLabel,
  className,
}: {
  children: ReactNode;
  pendingLabel?: ReactNode;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending} className={className}>
      {pending ? (pendingLabel ?? children) : children}
    </button>
  );
}
