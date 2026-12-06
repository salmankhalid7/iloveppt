"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { SLIDE_COUNT } from "@/ai/outline";
import { STYLE_FAMILIES } from "@/slides/tokens";
import { StyleFamilySchema } from "@/slides/schema";
import { createDeck, type CreateDeckState } from "./actions";

export interface SourceOption {
  id: string;
  filename: string;
  wordCount: number;
}

const field = "rounded-md border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700";

export function NewDeckForm({
  sources,
  defaultSourceId,
  allowance,
}: {
  sources: SourceOption[];
  defaultSourceId?: string;
  /** Monthly AI decks: shown before generating (PLAN.md §9: show the cost before the action). */
  allowance: { used: number; limit: number; planName: string };
}) {
  const left = Math.max(0, allowance.limit - allowance.used);
  const [state, action] = useActionState<CreateDeckState, FormData>(createDeck, {});

  return (
    <form action={action} className="flex flex-col gap-6">
      <label className="flex flex-col gap-2 text-sm">
        <span className="font-medium">Source document</span>
        <select name="sourceDocId" required defaultValue={defaultSourceId ?? sources[0]?.id} className={field}>
          {sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.filename} ({s.wordCount.toLocaleString("en-US")} words)
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-2 text-sm">
        <span className="font-medium">Who is it for?</span>
        <input name="audience" required maxLength={200} placeholder="e.g. Seed investors, the client's leadership team" className={field} />
      </label>

      <label className="flex flex-col gap-2 text-sm">
        <span className="font-medium">What should they do or believe afterwards?</span>
        <textarea name="goal" required maxLength={300} rows={2} placeholder="e.g. Approve the Riverside pilot in January" className={field} />
      </label>

      <label className="flex flex-col gap-2 text-sm">
        <span className="font-medium">Number of slides</span>
        <input
          name="slideCount"
          type="number"
          required
          min={SLIDE_COUNT.min}
          max={SLIDE_COUNT.max}
          defaultValue={10}
          className={`${field} w-28`}
        />
      </label>

      <fieldset className="flex flex-col gap-2 text-sm">
        <legend className="mb-2 font-medium">Style</legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {StyleFamilySchema.options.map((family, i) => {
            const s = STYLE_FAMILIES[family];
            return (
              <label
                key={family}
                className="flex cursor-pointer items-center gap-3 rounded-lg border border-zinc-200 p-3 has-[:checked]:border-zinc-900 has-[:checked]:ring-1 has-[:checked]:ring-zinc-900 dark:border-zinc-800 dark:has-[:checked]:border-zinc-100 dark:has-[:checked]:ring-zinc-100"
              >
                <input type="radio" name="styleFamily" value={family} defaultChecked={i === 0} className="sr-only" />
                <span
                  aria-hidden
                  className="flex h-10 w-16 items-end gap-1 rounded p-1.5"
                  style={{ background: s.colors.background, boxShadow: "inset 0 0 0 1px rgba(0,0,0,.1)" }}
                >
                  <span className="h-2 w-6" style={{ background: s.colors.primary }} />
                  <span className="h-2 w-3" style={{ background: s.colors.accent }} />
                </span>
                <span className="flex flex-col">
                  <span className="font-medium">{s.name}</span>
                  <span className="text-zinc-500" style={{ fontFamily: s.fonts.heading.css }}>
                    {s.fonts.heading.family}
                    {s.fonts.heading.family !== s.fonts.body.family ? ` + ${s.fonts.body.family}` : ""}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-4">
        <SubmitButton
          pendingLabel="Starting…"
          className="rounded-full bg-foreground px-5 py-2.5 text-sm font-medium text-background disabled:opacity-60"
        >
          Generate deck
        </SubmitButton>
        <p role="status" aria-live="polite" className="text-sm text-red-700 dark:text-red-300">
          {state.error}
        </p>
      </div>
      <p className="text-sm text-zinc-500">
        Uses 1 of your {allowance.limit} AI decks this month on the {allowance.planName} plan ({left} left
        {left === 0 ? (
          <>
            ; <a href="/pricing" className="underline">upgrade</a> for more
          </>
        ) : null}
        ). Takes about a minute. Every number on a slide will cite its source sentence.
      </p>
    </form>
  );
}
