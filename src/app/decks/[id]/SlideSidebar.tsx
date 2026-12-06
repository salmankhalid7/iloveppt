"use client";

import { useState, type DragEvent, type KeyboardEvent } from "react";
import { canDelete, canDuplicate } from "@/editor/ops";
import { ScaledSlide } from "@/slides/ScaledSlide";
import type { Slide } from "@/slides/schema";
import type { Look } from "@/slides/tokens";
import { SlideView } from "@/slides/SlideView";

export interface SidebarActions {
  select(id: string): void;
  move(from: number, to: number): void;
  duplicate(index: number): void;
  remove(index: number): void;
}

/**
 * Slide thumbnails: click to select, drag to reorder, or use the buttons /
 * Alt+↑ and Alt+↓ on a focused thumbnail. Duplicate and delete per slide.
 */
export function SlideSidebar({
  slides,
  family,
  selectedId,
  attention,
  disabled,
  actions,
}: {
  slides: Slide[];
  family: Look;
  selectedId: string;
  attention: Set<string>;
  disabled: boolean;
  actions: SidebarActions;
}) {
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  // Index of the gap the dragged slide would land in (0…length).
  const [dropGap, setDropGap] = useState<number | null>(null);

  const onDragOver = (e: DragEvent<HTMLLIElement>, i: number) => {
    if (dragFrom === null) return;
    e.preventDefault();
    const box = e.currentTarget.getBoundingClientRect();
    setDropGap(e.clientY < box.top + box.height / 2 ? i : i + 1);
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    if (dragFrom !== null && dropGap !== null) {
      // Removing the dragged slide shifts later gaps up by one.
      const to = dropGap > dragFrom ? dropGap - 1 : dropGap;
      if (to !== dragFrom) actions.move(dragFrom, to);
    }
    setDragFrom(null);
    setDropGap(null);
  };
  const onKeyDown = (e: KeyboardEvent, i: number) => {
    if (!e.altKey || disabled) return;
    if (e.key === "ArrowUp" && i > 0) {
      e.preventDefault();
      actions.move(i, i - 1);
    } else if (e.key === "ArrowDown" && i < slides.length - 1) {
      e.preventDefault();
      actions.move(i, i + 1);
    }
  };

  const tool =
    "rounded px-1.5 py-0.5 text-xs text-zinc-600 hover:bg-zinc-100 disabled:opacity-30 dark:text-zinc-300 dark:hover:bg-zinc-800";

  return (
    <nav aria-label="Slides" className="lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto lg:pr-1">
      <ol className="flex gap-3 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible" onDragLeave={() => setDropGap(null)}>
        {slides.map((slide, i) => {
          const selected = slide.id === selectedId;
          return (
            <li
              key={slide.id}
              draggable={!disabled}
              onDragStart={(e) => {
                setDragFrom(i);
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragEnd={() => {
                setDragFrom(null);
                setDropGap(null);
              }}
              onDragOver={(e) => onDragOver(e, i)}
              onDrop={onDrop}
              className={`group relative w-44 shrink-0 lg:w-auto ${dragFrom === i ? "opacity-40" : ""}`}
            >
              {dropGap === i && <span aria-hidden className="absolute -top-2 left-0 right-0 h-0.5 rounded bg-blue-600" />}
              {dropGap === i + 1 && i === slides.length - 1 && (
                <span aria-hidden className="absolute -bottom-2 left-0 right-0 h-0.5 rounded bg-blue-600" />
              )}
              <div className="flex gap-2">
                <span className={`w-5 pt-1 text-right text-xs tabular-nums ${attention.has(slide.id) ? "font-semibold text-amber-600" : "text-zinc-500"}`}>
                  {i + 1}
                  {slide.locked?.includes("*") && (
                    <span className="block" title="Slide locked against AI edits" aria-label="locked">
                      🔒
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => actions.select(slide.id)}
                  onKeyDown={(e) => onKeyDown(e, i)}
                  aria-current={selected ? "true" : undefined}
                  aria-label={`Slide ${i + 1}${attention.has(slide.id) ? ", needs a look" : ""}. Alt+arrow keys to move.`}
                  className={`block flex-1 overflow-hidden rounded ring-offset-2 ring-offset-background transition ${
                    selected ? "ring-2 ring-blue-600" : "ring-1 ring-black/10 hover:ring-black/30 dark:ring-white/10"
                  }`}
                >
                  <ScaledSlide>
                    <SlideView slide={slide} family={family} />
                  </ScaledSlide>
                </button>
              </div>
              <div
                className={`mt-1 flex justify-end gap-0.5 ${selected ? "" : "opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"}`}
              >
                <button type="button" className={tool} disabled={disabled || i === 0} onClick={() => actions.move(i, i - 1)} aria-label={`Move slide ${i + 1} up`}>
                  ↑
                </button>
                <button
                  type="button"
                  className={tool}
                  disabled={disabled || i === slides.length - 1}
                  onClick={() => actions.move(i, i + 1)}
                  aria-label={`Move slide ${i + 1} down`}
                >
                  ↓
                </button>
                <button type="button" className={tool} disabled={disabled || !canDuplicate(slides)} onClick={() => actions.duplicate(i)}>
                  Duplicate
                </button>
                <button
                  type="button"
                  className={`${tool} hover:text-red-700 dark:hover:text-red-300`}
                  disabled={disabled || !canDelete(slides)}
                  onClick={() => actions.remove(i)}
                >
                  Delete
                </button>
              </div>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
