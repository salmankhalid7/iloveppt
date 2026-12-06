"use client";

import { useState } from "react";
import type { Issue } from "@/quality/checks";
import type { Slide } from "@/slides/schema";
import { checkQuality } from "./actions";

type Found = Issue & { fixable: boolean };

/**
 * Quality check (PLAN.md §7): code checks on demand, an optional AI review of
 * the rendered slides, and automatic fixes (applied as one undoable change).
 */
export function QualityPanel({
  deckId,
  slides,
  busy,
  onSelect,
  onFixed,
}: {
  deckId: string;
  slides: Slide[];
  /** Unsaved changes: the check reads the saved deck, so wait for the save. */
  busy: boolean;
  onSelect(slideId: string): void;
  onFixed(slides: Slide[], fixed: number): void;
}) {
  const [issues, setIssues] = useState<Found[] | null>(null);
  const [running, setRunning] = useState<"check" | "ai" | "fix" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [vision, setVision] = useState(false);

  const run = async (mode: "check" | "ai" | "fix") => {
    setRunning(mode);
    setError(null);
    try {
      const r = await checkQuality({ deckId, ai: mode !== "check", fix: mode === "fix" });
      if (!r.ok) setError(r.message);
      else {
        setIssues(r.issues);
        setVision(r.vision);
        if (mode === "fix" && r.slides && r.fixed) onFixed(r.slides, r.fixed);
      }
    } catch {
      setError("The check failed. Please try again.");
    } finally {
      setRunning(null);
    }
  };

  const number = (id: string) => slides.findIndex((s) => s.id === id) + 1;
  const errors = issues?.filter((i) => i.severity === "error").length ?? 0;
  const fixable = issues?.filter((i) => i.fixable).length ?? 0;
  const btn = "rounded-full px-3 py-1.5 text-sm ring-1 ring-zinc-300 hover:bg-zinc-50 disabled:opacity-50 dark:ring-zinc-700 dark:hover:bg-zinc-900";

  return (
    <section aria-label="Quality check" className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Quality check</h2>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn} disabled={!!running || busy} onClick={() => run("check")}>
            {running === "check" ? "Checking…" : "Check deck"}
          </button>
          <button type="button" className={btn} disabled={!!running || busy} onClick={() => run("ai")} title="Also has the AI look at the rendered slides">
            {running === "ai" ? "Reviewing…" : "Review with AI"}
          </button>
          {fixable > 0 && (
            <button type="button" className="rounded-full bg-foreground px-3 py-1.5 text-sm text-background disabled:opacity-50" disabled={!!running || busy} onClick={() => run("fix")}>
              {running === "fix" ? "Fixing…" : `Fix ${fixable} automatically`}
            </button>
          )}
        </div>
      </div>
      {busy && <p className="text-xs text-zinc-500">Saving your last change first…</p>}
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      {issues && (
        <div aria-live="polite" className="flex flex-col gap-2">
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            {issues.length === 0
              ? `No problems found${vision ? ", including the AI review" : ""}.`
              : `${issues.length} ${issues.length === 1 ? "thing" : "things"} to look at${errors ? ` (${errors} broken)` : ""}${vision ? ", including the AI review" : ""}.`}
          </p>
          <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
            {issues.map((i, k) => (
              <li key={k}>
                <button
                  type="button"
                  onClick={() => onSelect(i.slideId)}
                  className="flex w-full gap-3 rounded-md px-2 py-1.5 text-left text-sm hover:bg-zinc-50 dark:hover:bg-zinc-900"
                >
                  <span className="w-14 shrink-0 tabular-nums text-zinc-500">Slide {number(i.slideId)}</span>
                  <span className={i.severity === "error" ? "text-red-800 dark:text-red-300" : "text-amber-800 dark:text-amber-200"}>{i.message}</span>
                  {i.fixable && <span className="ml-auto shrink-0 text-xs text-zinc-500">fixable</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
