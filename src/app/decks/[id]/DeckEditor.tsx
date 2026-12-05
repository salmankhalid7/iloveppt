"use client";

import { useCallback, useRef, useState } from "react";
import type { SlideVerification } from "@/ai/grounding";
import { deleteSlide, duplicateSlide, moveSlide, selectionAfterDelete } from "@/editor/ops";
import { ScaledSlide } from "@/slides/ScaledSlide";
import type { Slide, StyleFamily } from "@/slides/schema";
import { SlideView } from "@/slides/SlideView";
import { saveSlides } from "./actions";
import { SlideSidebar } from "./SlideSidebar";
import { SourcesPanel } from "./SourcesPanel";

type SaveState = "saved" | "saving" | "error" | "conflict";

const SAVE_LABEL: Record<SaveState, string> = {
  saved: "All changes saved",
  saving: "Saving…",
  error: "Couldn't save the last change",
  conflict: "Changed elsewhere",
};

/**
 * The deck editor (PLAN.md Phase 4). Every change is applied locally at once
 * and saved in order; a version conflict stops editing so nothing is
 * silently overwritten.
 */
export function DeckEditor({
  deckId,
  family,
  initialSlides,
  initialVersion,
  attention,
  checks,
}: {
  deckId: string;
  family: StyleFamily;
  initialSlides: Slide[];
  initialVersion: string;
  /** Slide ids the generator flagged (couldn't write or fit) or with unverified numbers. */
  attention: string[];
  /** Number verification per slide id (null: no source document to check against). */
  checks: Record<string, SlideVerification | null>;
}) {
  const [slides, setSlides] = useState(initialSlides);
  const [selectedId, setSelectedId] = useState(initialSlides[0]?.id ?? "");
  const [save, setSave] = useState<SaveState>("saved");
  const [undo, setUndo] = useState<{ slides: Slide[]; selectedId: string; label: string } | null>(null);
  const version = useRef(initialVersion);
  const queue = useRef(Promise.resolve());
  const blocked = useRef(false);
  const [checkMap, setCheckMap] = useState(checks);
  const [flagged, setFlagged] = useState(() => new Set(attention));

  const persist = useCallback(
    (next: Slide[]) => {
      // Saves run one at a time, in order, each with the version the last one returned.
      queue.current = queue.current.then(async () => {
        if (blocked.current) return;
        setSave("saving");
        try {
          const r = await saveSlides({ deckId, slides: next, version: version.current });
          if (r.ok) {
            version.current = r.updatedAt;
            setSave("saved");
          } else {
            if (r.reason === "conflict") blocked.current = true;
            setSave(r.reason === "conflict" ? "conflict" : "error");
          }
        } catch {
          setSave("error");
        }
      });
    },
    [deckId],
  );

  const apply = (next: Slide[], opts: { select?: string; undoLabel?: string } = {}) => {
    if (blocked.current || next === slides) return;
    setUndo(opts.undoLabel ? { slides, selectedId, label: opts.undoLabel } : null);
    setSlides(next);
    if (opts.select) setSelectedId(opts.select);
    persist(next);
  };

  const index = Math.max(0, slides.findIndex((s) => s.id === selectedId));
  const selected = slides[index];

  const actions = {
    select: setSelectedId,
    move: (from: number, to: number) => apply(moveSlide(slides, from, to)),
    duplicate: (i: number) => {
      const next = duplicateSlide(slides, i);
      const copy = next[i + 1];
      // A copy says the same things as its original: same checks, same flags.
      setCheckMap((m) => ({ ...m, [copy.id]: m[slides[i].id] ?? null }));
      if (flagged.has(slides[i].id)) setFlagged((f) => new Set(f).add(copy.id));
      apply(next, { select: copy.id });
    },
    remove: (i: number) => {
      const next = deleteSlide(slides, i);
      apply(next, { select: next[selectionAfterDelete(slides.length, i)]?.id, undoLabel: `Slide ${i + 1} deleted` });
    },
  };

  const conflict = save === "conflict";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <span role="status" aria-live="polite" className={save === "error" || conflict ? "text-red-700 dark:text-red-300" : "text-zinc-500"}>
          {SAVE_LABEL[save]}
        </span>
        {undo && !conflict && (
          <span className="flex items-center gap-2 rounded-full bg-zinc-100 px-3 py-1 dark:bg-zinc-800">
            {undo.label}
            <button
              type="button"
              className="font-medium underline underline-offset-4"
              onClick={() => {
                const back = undo;
                setUndo(null);
                apply(back.slides, { select: back.selectedId });
              }}
            >
              Undo
            </button>
          </span>
        )}
      </div>

      {conflict && (
        <p role="alert" className="flex flex-wrap items-center gap-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-900 dark:bg-red-950 dark:text-red-200">
          This deck was changed somewhere else (another tab?). Your last change wasn&apos;t saved.
          <button type="button" onClick={() => window.location.reload()} className="font-medium underline underline-offset-4">
            Reload the latest version
          </button>
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <SlideSidebar slides={slides} family={family} selectedId={selected?.id ?? ""} attention={flagged} disabled={conflict} actions={actions} />

        {selected && (
          <section aria-label={`Slide ${index + 1}`} className="flex min-w-0 flex-col gap-3">
            <ScaledSlide className="rounded-md shadow-sm ring-1 ring-black/10 dark:ring-white/10">
              <SlideView slide={selected} family={family} />
            </ScaledSlide>
            <div className="flex items-center justify-between text-xs text-zinc-500">
              <span>
                Slide {index + 1} of {slides.length} · {selected.type.replaceAll("_", " ")}
              </span>
              {flagged.has(selected.id) && <span className="font-medium text-amber-700 dark:text-amber-300">Needs a look</span>}
            </div>
            {checkMap[selected.id] && <SourcesPanel slideNumber={index + 1} verification={checkMap[selected.id]!} />}
          </section>
        )}
      </div>
    </div>
  );
}
