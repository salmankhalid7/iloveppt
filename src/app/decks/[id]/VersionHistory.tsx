"use client";

import { useEffect, useState } from "react";
import type { VersionReason, VersionSummary } from "@/lib/versionStore";
import { ScaledSlide } from "@/slides/ScaledSlide";
import type { Slide } from "@/slides/schema";
import type { Look } from "@/slides/tokens";
import { SlideView } from "@/slides/SlideView";
import { getVersion, listVersions } from "./actions";

const REASON: Record<VersionReason, string> = {
  ai_generate: "As generated",
  ai_edit: "Before an AI edit",
  manual: "Checkpoint while editing",
  restore: "Before restoring a version",
};

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** Saved versions of the deck: preview one, restore it (restoring is itself undoable). */
export function VersionHistory({
  deckId,
  family,
  disabled,
  onRestore,
  onClose,
}: {
  deckId: string;
  family: Look;
  disabled: boolean;
  onRestore(slides: Slide[], when: string): void;
  onClose(): void;
}) {
  const [versions, setVersions] = useState<VersionSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<{ id: string; slides: Slide[] | null } | null>(null);

  useEffect(() => {
    let live = true;
    listVersions(deckId)
      .then((v) => live && setVersions(v))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [deckId]);

  const preview = async (id: string) => {
    if (open?.id === id) return setOpen(null);
    setOpen({ id, slides: null });
    const slides = await getVersion(deckId, id).catch(() => null);
    setOpen((o) => (o?.id === id ? { id, slides } : o));
  };

  return (
    <section aria-label="Version history" className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Version history</h2>
        <button type="button" onClick={onClose} className="text-sm text-zinc-500 hover:underline">
          Close
        </button>
      </div>
      <p className="text-xs text-zinc-500">
        Saved when the deck was generated, before every AI edit or restore, and every 10 minutes while you edit.
      </p>

      {failed && <p className="text-sm text-red-700 dark:text-red-300">Couldn&apos;t load the history.</p>}
      {!versions && !failed && <p className="text-sm text-zinc-500">Loading…</p>}
      {versions?.length === 0 && <p className="text-sm text-zinc-500">No saved versions yet.</p>}

      <ul className="flex max-h-[28rem] flex-col gap-1 overflow-y-auto">
        {versions?.map((v) => (
          <li key={v.id} className="flex flex-col gap-2 rounded-md px-2 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-900">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className="font-medium tabular-nums">{when(v.createdAt)}</span>
              <span className="text-zinc-500">{REASON[v.reason]}</span>
              <span className="min-w-0 flex-1 truncate text-zinc-500">
                {v.slideCount} slides · “{v.firstTitle}”
              </span>
              <button type="button" className="text-sm hover:underline" aria-expanded={open?.id === v.id} onClick={() => preview(v.id)}>
                {open?.id === v.id ? "Hide" : "Preview"}
              </button>
            </div>
            {open?.id === v.id && (
              <div className="flex flex-col gap-2">
                {!open.slides ? (
                  <p className="text-sm text-zinc-500">Loading…</p>
                ) : (
                  <>
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {open.slides.map((s) => (
                        <div key={s.id} className="w-32 shrink-0 overflow-hidden rounded ring-1 ring-black/10 dark:ring-white/10" aria-hidden>
                          <ScaledSlide>
                            <SlideView slide={s} family={family} />
                          </ScaledSlide>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onRestore(open.slides!, when(v.createdAt))}
                      className="self-start rounded-full bg-foreground px-4 py-1.5 text-sm text-background disabled:opacity-50"
                    >
                      Restore this version
                    </button>
                  </>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
