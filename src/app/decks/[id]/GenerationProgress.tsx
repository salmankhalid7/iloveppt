"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { GenerationStage } from "@/ai/generateDeck";
import type { DeckGenerationStatus } from "@/lib/generation";

const STEPS: { stage: GenerationStage; label: string }[] = [
  { stage: "planning", label: "Planning the story" },
  { stage: "writing", label: "Writing slides" },
  { stage: "fitting", label: "Fitting text to layouts" },
  { stage: "checking", label: "Checking quality" },
];
const ORDER: GenerationStage[] = ["queued", "planning", "writing", "fitting", "checking", "done"];
const POLL_MS = 2000;

export function GenerationProgress({ deckId, initial }: { deckId: string; initial: DeckGenerationStatus }) {
  const router = useRouter();
  const [status, setStatus] = useState(initial);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let stopped = false;
    const tick = async () => {
      try {
        const res = await fetch(`/api/decks/${deckId}/status`, { cache: "no-store" });
        if (res.ok) {
          const next = (await res.json()) as DeckGenerationStatus;
          if (stopped) return;
          setStatus(next);
          // Finished or failed: reload the page to show the deck or the error.
          if (next.status !== "generating") {
            router.refresh();
            return;
          }
        }
      } catch {
        // Network blip: try again on the next tick.
      }
      if (!stopped) timer = setTimeout(tick, POLL_MS);
    };
    let timer = setTimeout(tick, POLL_MS);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(clock);
    };
  }, [deckId, router]);

  const g = status.generation;
  const current = ORDER.indexOf(g?.stage ?? "queued");
  const elapsed = g ? Math.max(0, Math.round((now - Date.parse(g.startedAt)) / 1000)) : 0;

  return (
    <section aria-live="polite" className="flex flex-col gap-6 rounded-lg border border-zinc-200 p-6 dark:border-zinc-800">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-lg font-semibold">Generating your deck…</h2>
        <span className="font-mono text-sm text-zinc-500">{elapsed}s</span>
      </div>
      <ol className="flex flex-col gap-3">
        {STEPS.map((step) => {
          const idx = ORDER.indexOf(step.stage);
          const state = idx < current ? "done" : idx === current ? "active" : "todo";
          return (
            <li key={step.stage} className="flex items-center gap-3 text-sm">
              <span
                aria-hidden
                className={`flex h-5 w-5 items-center justify-center rounded-full text-xs ${
                  state === "done"
                    ? "bg-foreground text-background"
                    : state === "active"
                      ? "animate-pulse border-2 border-foreground"
                      : "border border-zinc-300 dark:border-zinc-700"
                }`}
              >
                {state === "done" ? "✓" : ""}
              </span>
              <span className={state === "todo" ? "text-zinc-400" : ""}>
                {step.label}
                {state === "active" && step.stage === "writing" && g && g.total > 0 ? ` (${g.done} of ${g.total})` : ""}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="text-sm text-zinc-500">You can leave this page; the deck keeps generating.</p>
    </section>
  );
}
