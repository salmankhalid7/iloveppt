"use client";

import { useState } from "react";
import type { EditProposal, EditScope, ProposedChange } from "@/ai/scopedEdit";
import { diffWords } from "@/editor/diff";
import { limitFor, pathKey, type FieldPath } from "@/editor/fields";
import type { Slide } from "@/slides/schema";
import { proposeEdit } from "./actions";

const QUICK = ["Make it shorter", "Make it punchier", "Make it more formal", "Fix grammar and spelling"];

type Target = "field" | "slide" | "deck";

/**
 * Scoped AI edit (PLAN.md §7): pick what to change (the text you clicked,
 * this slide, or the whole deck), say how, then accept or reject the result
 * shown as a word diff. Locked text is never sent as editable.
 */
export function AiEditPanel({
  deckId,
  slides,
  slide,
  slideNumber,
  fieldPath,
  disabled,
  onAccept,
}: {
  deckId: string;
  slides: Slide[];
  slide: Slide;
  slideNumber: number;
  /** The last field clicked on this slide, if any. */
  fieldPath: FieldPath | null;
  disabled: boolean;
  onAccept(changes: ProposedChange[]): void;
}) {
  const [target, setTarget] = useState<Target>(fieldPath ? "field" : "slide");
  const [instruction, setInstruction] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposal, setProposal] = useState<EditProposal | null>(null);
  const [rejected, setRejected] = useState<Set<number>>(new Set());

  const fieldLabel = fieldPath ? (limitFor(slide.type, fieldPath)?.label ?? "Text") : null;
  const effective: Target = target === "field" && !fieldPath ? "slide" : target;
  const scope: EditScope =
    effective === "field" ? { kind: "field", slideId: slide.id, path: fieldPath! } : effective === "slide" ? { kind: "slide", slideId: slide.id } : { kind: "deck" };

  const ask = async (text = instruction) => {
    if (busy || disabled) return;
    setBusy(true);
    setError(null);
    setProposal(null);
    setRejected(new Set());
    try {
      const r = await proposeEdit({ deckId, scope, instruction: text });
      if (r.ok) setProposal(r.proposal);
      else setError(r.message);
    } catch {
      setError("The AI edit failed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const numberOf = (id: string) => slides.findIndex((s) => s.id === id) + 1;
  const accepted = proposal?.changes.filter((_, i) => !rejected.has(i)) ?? [];

  return (
    <section aria-label="Edit with AI" className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Edit with AI</h2>
        <span className="text-xs text-zinc-500">Text edits don&apos;t use credits. Locked text is left alone.</span>
      </div>

      <fieldset className="flex flex-wrap gap-2 text-sm" disabled={busy || disabled}>
        <legend className="sr-only">What to change</legend>
        {(
          [
            ["field", fieldLabel ? `This text (${fieldLabel.toLowerCase()})` : "This text (click some first)"],
            ["slide", `Slide ${slideNumber}`],
            ["deck", "Whole deck"],
          ] as const
        ).map(([value, label]) => (
          <label
            key={value}
            className={`cursor-pointer rounded-full px-3 py-1 ring-1 has-[:disabled]:cursor-default has-[:disabled]:opacity-50 ${
              effective === value ? "bg-zinc-900 text-white ring-zinc-900 dark:bg-white dark:text-zinc-900" : "ring-zinc-300 dark:ring-zinc-700"
            }`}
          >
            <input
              type="radio"
              name="ai-edit-target"
              value={value}
              className="sr-only"
              checked={effective === value}
              disabled={value === "field" && !fieldPath}
              onChange={() => setTarget(value)}
            />
            {label}
          </label>
        ))}
      </fieldset>

      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          ask();
        }}
      >
        <input
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          maxLength={500}
          placeholder="e.g. make it shorter, say it for a CFO, translate to French"
          aria-label="How should the AI change it?"
          disabled={busy || disabled}
          className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
        />
        <button
          type="submit"
          disabled={busy || disabled || instruction.trim().length < 3}
          className="rounded-full bg-foreground px-4 py-2 text-sm text-background disabled:opacity-50"
        >
          {busy ? "Thinking…" : "Suggest edit"}
        </button>
      </form>
      <div className="flex flex-wrap gap-2">
        {QUICK.map((q) => (
          <button
            key={q}
            type="button"
            disabled={busy || disabled}
            onClick={() => {
              setInstruction(q);
              ask(q);
            }}
            className="rounded-full px-2.5 py-1 text-xs text-zinc-600 ring-1 ring-zinc-200 hover:bg-zinc-50 disabled:opacity-50 dark:text-zinc-300 dark:ring-zinc-800 dark:hover:bg-zinc-900"
          >
            {q}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}

      {proposal && (
        <div className="flex flex-col gap-3" aria-live="polite">
          {proposal.changes.length === 0 ? (
            <p className="text-sm text-zinc-500">The AI didn&apos;t suggest any changes. Try a different instruction.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {proposal.changes.map((c, i) => (
                <li key={`${c.slideId}/${pathKey(c.path)}`} className="flex gap-3 rounded-md bg-zinc-50 p-3 text-sm dark:bg-zinc-900">
                  <input
                    type="checkbox"
                    className="mt-1"
                    aria-label={`Keep the change to slide ${numberOf(c.slideId)} ${c.label.toLowerCase()}`}
                    checked={!rejected.has(i)}
                    onChange={() =>
                      setRejected((r) => {
                        const next = new Set(r);
                        if (next.has(i)) next.delete(i);
                        else next.add(i);
                        return next;
                      })
                    }
                  />
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="text-xs text-zinc-500">
                      Slide {numberOf(c.slideId)} · {c.label}
                    </span>
                    <p className="leading-relaxed">
                      {diffWords(c.before, c.after).map((part, k) => (
                        <span key={k}>
                          {k > 0 && " "}
                          {part.kind === "same" ? (
                            part.text
                          ) : part.kind === "removed" ? (
                            <del className="bg-red-100 text-red-900 decoration-red-700 dark:bg-red-950 dark:text-red-200">{part.text}</del>
                          ) : (
                            <ins className="bg-green-100 text-green-900 no-underline dark:bg-green-950 dark:text-green-200">{part.text}</ins>
                          )}
                        </span>
                      ))}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {proposal.lockedCount > 0 && (
            <p className="text-xs text-zinc-500">
              {proposal.lockedCount} locked {proposal.lockedCount === 1 ? "field was" : "fields were"} left alone.
            </p>
          )}
          <div className="flex gap-2">
            {proposal.changes.length > 0 && (
              <button
                type="button"
                disabled={disabled || accepted.length === 0}
                onClick={() => {
                  onAccept(accepted);
                  setProposal(null);
                  setInstruction("");
                }}
                className="rounded-full bg-foreground px-4 py-1.5 text-sm text-background disabled:opacity-50"
              >
                Accept {accepted.length === proposal.changes.length ? "" : `${accepted.length} of ${proposal.changes.length}`}
              </button>
            )}
            <button type="button" onClick={() => setProposal(null)} className="rounded-full px-4 py-1.5 text-sm ring-1 ring-zinc-300 dark:ring-zinc-700">
              {proposal.changes.length > 0 ? "Reject" : "Close"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
