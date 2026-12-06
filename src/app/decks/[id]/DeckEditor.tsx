"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { applyField, getField, limitFor, meter, pathKey, type FieldPath } from "@/editor/fields";
import { Autosaver, type AutosaveState } from "@/editor/autosave";
import { emptyHistory, push, redo as redoStep, undo as undoStep } from "@/editor/history";
import { isLocked, isSlideLocked, toggleFieldLock, toggleSlideLock } from "@/editor/locks";
import { deleteSlide, duplicateSlide, moveSlide, selectionAfterDelete } from "@/editor/ops";
import type { DeckReview, FitNote } from "@/lib/deckReview";
import type { EditHandle } from "@/slides/editing/types";
import { ScaledSlide } from "@/slides/ScaledSlide";
import { LIMITS, SLIDE_TYPES, type Slide } from "@/slides/schema";
import type { Look } from "@/slides/tokens";
import { SlideView } from "@/slides/SlideView";
import { additionsFor, insertSlide, newSlide, removalsFor, removeItem } from "@/editor/additions";
import { applyChanges } from "@/editor/aiChanges";
import { TYPE_LABELS } from "@/editor/layouts";
import { saveSlides } from "./actions";
import { AiEditPanel } from "./AiEditPanel";
import { LayoutPicker } from "./LayoutPicker";
import { QualityPanel } from "./QualityPanel";
import { VersionHistory } from "./VersionHistory";
import { ChartEditor } from "./ChartEditor";
import { SlideSidebar } from "./SlideSidebar";
import { SourcesPanel } from "./SourcesPanel";

const SAVE_LABEL: Record<AutosaveState, string> = {
  saved: "All changes saved",
  saving: "Saving…",
  retrying: "Can't reach the server. Retrying…",
  error: "Couldn't save the last change",
  conflict: "Changed elsewhere",
};

const METER_COLOR = {
  ok: "text-zinc-500",
  near: "text-amber-700 dark:text-amber-300",
  over: "text-red-700 dark:text-red-300",
  empty: "text-red-700 dark:text-red-300",
} as const;

const TOOL =
  "rounded-md px-2.5 py-1 text-sm text-zinc-700 hover:bg-zinc-100 disabled:opacity-40 dark:text-zinc-200 dark:hover:bg-zinc-800";

const parsePath = (key: string): FieldPath => key.split(".").map((p) => (/^\d+$/.test(p) ? Number(p) : p));

/**
 * The deck editor (PLAN.md Phase 4). Every change is applied locally at once
 * and saved in order; a version conflict stops editing so nothing is
 * silently overwritten. Click text on the slide to edit it: a live counter
 * shows the field's limit, and text over the limit is never saved.
 */
export function DeckEditor({
  deckId,
  family,
  initialSlides,
  initialVersion,
  fallbacks,
  initialReview,
}: {
  deckId: string;
  family: Look;
  initialSlides: Slide[];
  initialVersion: string;
  /** Slide ids the generator couldn't fully write. */
  fallbacks: string[];
  /** Fit and number checks per slide id; refreshed by every save. */
  initialReview: DeckReview;
}) {
  const [slides, setSlides] = useState(initialSlides);
  const [selectedId, setSelectedId] = useState(initialSlides[0]?.id ?? "");
  const [save, setSave] = useState<AutosaveState>("saved");
  const [history, setHistory] = useState(emptyHistory);
  // Shown after a change worth a visible "Undo" (deleting a slide, restoring a version).
  const [notice, setNotice] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [review, setReview] = useState(initialReview);
  // Saves every change in order, collapsing changes made during a save, retrying when offline.
  const [saver] = useState(
    () =>
      new Autosaver({
        version: initialVersion,
        save: (next: Slide[], version: string, snapshot?: "ai_edit" | "restore") => saveSlides({ deckId, slides: next, version, snapshot }),
        onState: setSave,
        onSaved: (r) => setReview((old) => ({ overflow: r.review.overflow, checks: r.review.checks ?? old.checks })),
      }),
  );
  const [fallbackIds, setFallbackIds] = useState(() => new Set(fallbacks));
  // The field being typed in, for the live counter.
  const [active, setActive] = useState<{ path: FieldPath; text: string } | null>(null);
  // The last field clicked on this slide, for its lock toggle.
  const [lastPath, setLastPath] = useState<FieldPath | null>(null);
  // A field whose text couldn't be saved (over the limit, or emptied when required).
  const [invalid, setInvalid] = useState<{ slideId: string; key: string; message: string } | null>(null);
  // Bumped to throw away unsaved text on the slide (remounts it).
  const [resetCount, setResetCount] = useState(0);

  const flagged = useMemo(
    () =>
      new Set([
        ...fallbackIds,
        ...Object.keys(review.overflow),
        ...Object.entries(review.checks ?? {})
          .filter(([, c]) => c.unverified.length > 0)
          .map(([id]) => id),
      ]),
    [fallbackIds, review],
  );

  const persist = (next: Slide[], snapshot?: "ai_edit" | "restore") => saver.queue(next, snapshot);

  // Warn before leaving with changes the server doesn't have; retry as soon as the browser is back online.
  useEffect(() => {
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (saver.unsaved) e.preventDefault();
    };
    const online = () => saver.retryNow();
    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("online", online);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener("online", online);
    };
  }, [saver]);

  const discardUnsaved = () => {
    setActive(null);
    if (invalid) {
      setInvalid(null);
      setResetCount((n) => n + 1);
    }
  };

  const apply = (
    next: Slide[],
    opts: { select?: string; label?: string; notice?: boolean; snapshot?: "ai_edit" | "restore" } = {},
  ) => {
    if (saver.blocked || next === slides) return;
    const label = opts.label ?? "Edit";
    setHistory((h) => push(h, { slides, selectedId, label }));
    setNotice(opts.notice ? label : null);
    setSlides(next);
    if (opts.select) setSelectedId(opts.select);
    persist(next, opts.snapshot);
  };

  const travel = (dir: "undo" | "redo") => {
    if (saver.blocked) return;
    const step = (dir === "undo" ? undoStep : redoStep)(history, { slides, selectedId });
    if (!step) return;
    discardUnsaved();
    setHistory(step.history);
    setNotice(null);
    setSlides(step.to.slides);
    setSelectedId(step.to.slides.some((s) => s.id === step.to.selectedId) ? step.to.selectedId : (step.to.slides[0]?.id ?? ""));
    persist(step.to.slides);
  };

  // Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z (or Ctrl+Y), except while typing in a text field.
  const travelRef = useRef(travel);
  useEffect(() => {
    travelRef.current = travel;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === "z" || key === "y") {
        e.preventDefault();
        travelRef.current(key === "y" || e.shiftKey ? "redo" : "undo");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const index = Math.max(0, slides.findIndex((s) => s.id === selectedId));
  const selected = slides[index];

  const actions = {
    select: (id: string) => {
      if (id !== selectedId) {
        discardUnsaved();
        setLastPath(null);
      }
      setSelectedId(id);
    },
    move: (from: number, to: number) => apply(moveSlide(slides, from, to), { label: `Slide ${from + 1} moved` }),
    duplicate: (i: number) => {
      const next = duplicateSlide(slides, i);
      const copy = next[i + 1].id;
      const orig = slides[i].id;
      // A copy has the same text as its original, so the same checks apply until the next save.
      setReview((r) => ({
        overflow: r.overflow[orig] ? { ...r.overflow, [copy]: r.overflow[orig] } : r.overflow,
        checks: r.checks && r.checks[orig] ? { ...r.checks, [copy]: r.checks[orig] } : r.checks,
      }));
      discardUnsaved();
      apply(next, { select: copy, label: `Slide ${i + 1} duplicated` });
    },
    remove: (i: number) => {
      const next = deleteSlide(slides, i);
      discardUnsaved();
      apply(next, { select: next[selectionAfterDelete(slides.length, i)]?.id, label: `Slide ${i + 1} deleted`, notice: true });
    },
  };

  // A conflict or a rejected save stops editing until the page is reloaded.
  const conflict = save === "conflict" || save === "error";

  const edit: EditHandle | undefined =
    selected && !conflict
      ? {
          invalid: invalid?.slideId === selected.id ? invalid.key : undefined,
          label: (path) => limitFor(selected.type, path)?.label ?? "Text",
          isLocked: (path) => isLocked(selected, path),
          onFocus: (path) => {
            setLastPath(path);
            setActive({ path, text: String(getField(selected, path) ?? "") });
          },
          onInput: (path, text) => setActive({ path, text }),
          onCancel: () => {
            setActive(null);
            setInvalid(null);
          },
          onCommit: (path, text) => {
            setActive(null);
            const r = applyField(selected, path, text);
            if (!r.ok) {
              setInvalid({ slideId: selected.id, key: pathKey(path), message: r.message });
              return false;
            }
            setInvalid(null);
            if (r.changed) {
              if (fallbackIds.has(selected.id)) setFallbackIds((f) => new Set([...f].filter((id) => id !== selected.id)));
              apply(slides.map((s) => (s.id === selected.id ? r.slide : s)), { label: `${limitFor(selected.type, path)?.label ?? "Text"} edited` });
            }
            return true;
          },
        }
      : undefined;

  const replace = (next: Slide) => slides.map((s) => (s.id === next.id ? next : s));

  const live = active && selected ? meter(selected.type, active.path, active.text) : undefined;
  const fit = (selected && review.overflow[selected.id]) || [];
  const check = selected && review.checks?.[selected.id];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <span
          role="status"
          aria-live="polite"
          className={conflict ? "text-red-700 dark:text-red-300" : save === "retrying" ? "text-amber-700 dark:text-amber-300" : "text-zinc-500"}
        >
          {SAVE_LABEL[save]}
        </span>
        {notice && !conflict && (
          <span className="flex items-center gap-2 rounded-full bg-zinc-100 px-3 py-1 dark:bg-zinc-800">
            {notice}
            <button type="button" className="font-medium underline underline-offset-4" onClick={() => travel("undo")}>
              Undo
            </button>
          </span>
        )}
        <div className="ml-auto flex items-center gap-1">
          <select
            aria-label="Add a slide after this one"
            value=""
            disabled={conflict || slides.length >= LIMITS.slidesPerDeck}
            onChange={(e) => {
              const type = e.target.value as Slide["type"];
              if (!type) return;
              const slide = newSlide(type, slides);
              discardUnsaved();
              apply(insertSlide(slides, slide, index), { select: slide.id, label: `${TYPE_LABELS[type]} slide added` });
            }}
            className="rounded-md border border-zinc-300 bg-transparent px-2 py-1 text-sm disabled:opacity-40 dark:border-zinc-700"
          >
            <option value="">+ Add slide…</option>
            {SLIDE_TYPES.map((t) => (
              <option key={t} value={t}>
                {TYPE_LABELS[t]}
              </option>
            ))}
          </select>
          <button
            type="button"
            className={TOOL}
            disabled={conflict || history.past.length === 0}
            onClick={() => travel("undo")}
            title={history.past.length ? `Undo: ${history.past.at(-1)!.label} (Ctrl+Z)` : "Nothing to undo"}
          >
            Undo
          </button>
          <button
            type="button"
            className={TOOL}
            disabled={conflict || history.future.length === 0}
            onClick={() => travel("redo")}
            title={history.future.length ? `Redo: ${history.future.at(-1)!.label} (Ctrl+Shift+Z)` : "Nothing to redo"}
          >
            Redo
          </button>
          <button type="button" className={TOOL} aria-expanded={showHistory} onClick={() => setShowHistory((v) => !v)}>
            History
          </button>
        </div>
      </div>

      {showHistory && (
        <VersionHistory
          deckId={deckId}
          family={family}
          disabled={conflict}
          onClose={() => setShowHistory(false)}
          onRestore={(restored, when) => {
            discardUnsaved();
            apply(restored, { select: restored[0]?.id, label: `Restored the version from ${when}`, notice: true, snapshot: "restore" });
          }}
        />
      )}

      {conflict && (
        <p role="alert" className="flex flex-wrap items-center gap-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-900 dark:bg-red-950 dark:text-red-200">
          {save === "conflict"
            ? "This deck was changed somewhere else (another tab?). Your last change wasn't saved."
            : "Your last change couldn't be saved."}
          <button type="button" onClick={() => window.location.reload()} className="font-medium underline underline-offset-4">
            Reload the latest version
          </button>
        </p>
      )}

      <QualityPanel
        deckId={deckId}
        slides={slides}
        busy={save === "saving" || save === "retrying"}
        onSelect={(id) => actions.select(id)}
        onFixed={(next, fixed) => {
          discardUnsaved();
          apply(next, { label: `${fixed} quality ${fixed === 1 ? "fix" : "fixes"}`, notice: true, snapshot: "ai_edit" });
        }}
      />

      <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <SlideSidebar slides={slides} family={family} selectedId={selected?.id ?? ""} attention={flagged} disabled={conflict} actions={actions} />

        {selected && (
          <section aria-label={`Slide ${index + 1}`} className="flex min-w-0 flex-col gap-3">
            <ScaledSlide className="rounded-md shadow-sm ring-1 ring-black/10 dark:ring-white/10">
              <SlideView key={`${selected.id}:${resetCount}`} slide={selected} family={family} edit={edit} />
            </ScaledSlide>

            <div className="flex min-h-5 flex-wrap items-center justify-between gap-x-4 text-xs text-zinc-500">
              {live ? (
                <span aria-live="polite" className={`font-medium tabular-nums ${METER_COLOR[live.state]}`}>
                  {live.label}: {live.count} of {live.max} {live.unit}
                  {live.state === "over" && ` · remove ${live.count - live.max} to save`}
                  {live.state === "empty" && " · can't be empty"}
                </span>
              ) : (
                <span>
                  Slide {index + 1} of {slides.length} · {selected.type.replaceAll("_", " ")}
                  {!conflict && " · click any text to edit it"}
                </span>
              )}
              <span className="flex items-center gap-3">
                {flagged.has(selected.id) && <span className="font-medium text-amber-700 dark:text-amber-300">Needs a look</span>}
                {lastPath && getField(selected, lastPath) !== undefined && !isSlideLocked(selected) && (
                  <LockToggle
                    locked={isLocked(selected, lastPath)}
                    label={limitFor(selected.type, lastPath)?.label ?? "Text"}
                    disabled={conflict}
                    onToggle={() => {
                      const locked = isLocked(selected, lastPath);
                      apply(replace(toggleFieldLock(selected, lastPath)), {
                        label: `${limitFor(selected.type, lastPath)?.label ?? "Text"} ${locked ? "unlocked" : "locked"}`,
                      });
                    }}
                  />
                )}
                <LockToggle
                  locked={isSlideLocked(selected)}
                  label="Slide"
                  disabled={conflict}
                  onToggle={() =>
                    apply(replace(toggleSlideLock(selected)), { label: `Slide ${index + 1} ${isSlideLocked(selected) ? "unlocked" : "locked"}` })
                  }
                />
              </span>
            </div>

            {invalid?.slideId === selected.id && (
              <p role="alert" className="flex flex-wrap items-center gap-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-900 dark:bg-red-950 dark:text-red-200">
                Not saved: {invalid.message}
                <button type="button" onClick={discardUnsaved} className="font-medium underline underline-offset-4">
                  Put back the saved text
                </button>
              </p>
            )}
            {fit.length > 0 && <FitWarning slide={selected} notes={fit} />}
            {fallbackIds.has(selected.id) && (
              <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                The AI couldn&apos;t fully write this slide. Check the text and edit what&apos;s off.
              </p>
            )}
            {check && <SourcesPanel slideNumber={index + 1} verification={check} />}
            <AddToSlide
              slide={selected}
              disabled={conflict}
              onChange={(next, label, focus) => {
                discardUnsaved();
                apply(replace(next), { label });
                if (focus) setLastPath(focus);
              }}
            />
            {selected.type === "chart_takeaway" && (
              <ChartEditor
                key={`chart-${selected.id}`}
                chart={selected.chart}
                disabled={conflict}
                onApply={(chart) => apply(replace({ ...selected, chart }), { label: "Chart data edited" })}
              />
            )}
            <AiEditPanel
              key={`ai-${selected.id}`}
              deckId={deckId}
              slides={slides}
              slide={selected}
              slideNumber={index + 1}
              fieldPath={lastPath && getField(selected, lastPath) !== undefined ? lastPath : null}
              disabled={conflict}
              onAccept={(changes) => {
                discardUnsaved();
                const r = applyChanges(slides, changes);
                if (r.applied > 0) {
                  const edited = new Set(changes.map((c) => c.slideId));
                  setFallbackIds((f) => new Set([...f].filter((id) => !edited.has(id))));
                  apply(r.slides, {
                    label: r.stale ? `AI edit (${r.stale} skipped: text changed meanwhile)` : "AI edit",
                    notice: true,
                    snapshot: "ai_edit",
                  });
                } else {
                  setNotice("The AI edit wasn't applied: that text changed meanwhile");
                }
              }}
            />
            <LayoutPicker
              slide={selected}
              family={family}
              disabled={conflict}
              onPick={(next) => {
                discardUnsaved();
                apply(slides.map((s) => (s.id === selected.id ? next : s)));
              }}
            />
          </section>
        )}
      </div>
    </div>
  );
}

function FitWarning({ slide, notes }: { slide: Slide; notes: FitNote[] }) {
  return (
    <div role="alert" className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
      <strong>Text doesn&apos;t fit:</strong>
      <ul className="mt-1 list-disc pl-5">
        {notes.map((n) => {
          const label = limitFor(slide.type, parsePath(n.path))?.label ?? "Text";
          return (
            <li key={n.path}>
              {n.wordTooWide
                ? `${label} has a word too long for its box.`
                : `${label} needs ${n.lines} lines; there's room for ${n.maxLines}. Shorten it.`}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Locks keep text away from AI edits; the user can still edit it by hand. */
function LockToggle({ locked, label, disabled, onToggle }: { locked: boolean; label: string; disabled: boolean; onToggle(): void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={locked}
      // Keep focus in the text being edited.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onToggle}
      title={locked ? `${label} is locked: AI edits won't change it` : `Lock ${label.toLowerCase()} so AI edits won't change it`}
      className={`rounded-full px-2 py-0.5 ring-1 disabled:opacity-40 ${
        locked ? "bg-amber-100 text-amber-900 ring-amber-300 dark:bg-amber-950 dark:text-amber-200 dark:ring-amber-800" : "ring-zinc-300 hover:bg-zinc-100 dark:ring-zinc-700 dark:hover:bg-zinc-800"
      }`}
    >
      {locked ? `🔒 ${label} locked` : `Lock ${label.toLowerCase()}`}
    </button>
  );
}

/** Optional text and list items the slide doesn't have yet, and items that can be removed. */
function AddToSlide({
  slide,
  disabled,
  onChange,
}: {
  slide: Slide;
  disabled: boolean;
  onChange(next: Slide, label: string, focus?: FieldPath): void;
}) {
  const adds = additionsFor(slide);
  const removals = removalsFor(slide);
  if (!adds.length && !removals.length) return null;
  const chip =
    "rounded-full px-2.5 py-1 text-xs text-zinc-700 ring-1 ring-zinc-300 hover:bg-zinc-50 disabled:opacity-50 dark:text-zinc-200 dark:ring-zinc-700 dark:hover:bg-zinc-900";
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Add to this slide">
      <span className="text-xs text-zinc-500">Add:</span>
      {adds.map((a) => (
        <button key={a.key + a.label} type="button" className={chip} disabled={disabled} onClick={() => onChange(a.apply(slide), `${a.label} added`, a.path)}>
          + {a.label}
        </button>
      ))}
      {removals.map((r) => (
        <button key={`rm${r.index}`} type="button" className={chip} disabled={disabled} onClick={() => onChange(removeItem(slide, r.index), `${r.label} removed`)}>
          − {r.label}
        </button>
      ))}
    </div>
  );
}
