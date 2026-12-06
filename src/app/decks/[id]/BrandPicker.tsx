"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { setDeckBrand } from "./actions";

/** Choose which brand kit this deck uses (colours, heading font, logo). */
export function BrandPicker({ deckId, kits, current }: { deckId: string; kits: { id: string; name: string }[]; current: string | null }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-1 text-sm">
      <span className="flex items-center gap-2">
        <label htmlFor="brand-kit" className="text-zinc-500">
          Brand
        </label>
        <select
          id="brand-kit"
          value={current ?? ""}
          disabled={pending}
          onChange={(e) =>
            start(async () => {
              setError(null);
              const r = await setDeckBrand({ deckId, kitId: e.target.value || null }).catch(() => ({ ok: false as const, error: "Couldn't change the brand." }));
              if (!r.ok) setError(r.error);
            })
          }
          className="rounded-md border border-zinc-300 bg-transparent px-2 py-1 disabled:opacity-50 dark:border-zinc-700"
        >
          <option value="">None (style colours)</option>
          {kits.map((k) => (
            <option key={k.id} value={k.id}>
              {k.name}
            </option>
          ))}
        </select>
        <Link href="/brand-kits" className="text-zinc-500 hover:underline">
          {kits.length ? "Edit kits" : "Create a kit"}
        </Link>
      </span>
      {error && (
        <span role="alert" className="text-red-700 dark:text-red-300">
          {error}
        </span>
      )}
    </div>
  );
}
