"use client";

import { layoutOptions } from "@/editor/layouts";
import { ScaledSlide } from "@/slides/ScaledSlide";
import type { Slide } from "@/slides/schema";
import type { Look } from "@/slides/tokens";
import { SlideView } from "@/slides/SlideView";

/** Layouts the selected slide can switch to, previewed with its own content. */
export function LayoutPicker({
  slide,
  family,
  disabled,
  onPick,
}: {
  slide: Slide;
  family: Look;
  disabled: boolean;
  onPick(next: Slide): void;
}) {
  const options = layoutOptions(slide);
  if (options.length < 2) return null;
  return (
    <fieldset className="flex flex-col gap-2" disabled={disabled}>
      <legend className="mb-2 text-xs font-medium text-zinc-500">Layout</legend>
      <div className="flex flex-wrap gap-3">
        {options.map((o) => (
          <button
            key={o.key}
            type="button"
            aria-pressed={o.current}
            aria-label={`Layout: ${o.label}`}
            onClick={() => !o.current && onPick(o.slide)}
            className={`flex w-40 flex-col gap-1 rounded text-left text-xs disabled:opacity-50 ${o.current ? "" : "hover:opacity-90"}`}
          >
            <span
              aria-hidden
              className={`block overflow-hidden rounded ring-offset-2 ring-offset-background ${
                o.current ? "ring-2 ring-blue-600" : "ring-1 ring-black/10 dark:ring-white/10"
              }`}
            >
              <ScaledSlide>
                <SlideView slide={o.slide} family={family} />
              </ScaledSlide>
            </span>
            <span className={o.current ? "font-medium" : "text-zinc-600 dark:text-zinc-300"}>{o.label}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
