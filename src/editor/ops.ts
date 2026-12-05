import { LIMITS, type Slide } from "@/slides/schema";

/**
 * Deck editing operations (PLAN.md Phase 4). Pure: they take slides and
 * return new slides, never mutate, and leave every other slide untouched.
 */

/** Move the slide at `from` so it ends up at index `to`. */
export function moveSlide(slides: Slide[], from: number, to: number): Slide[] {
  if (from < 0 || from >= slides.length) return slides;
  const target = Math.max(0, Math.min(slides.length - 1, to));
  if (target === from) return slides;
  const next = [...slides];
  const [moved] = next.splice(from, 1);
  next.splice(target, 0, moved);
  return next;
}

/** A slide id not used in the deck ("s7", "s8", …). */
export function nextSlideId(slides: Slide[]): string {
  const used = new Set(slides.map((s) => s.id));
  let n = slides.length + 1;
  while (used.has(`s${n}`)) n++;
  return `s${n}`;
}

export const canDuplicate = (slides: Slide[]) => slides.length < LIMITS.slidesPerDeck;
/** A deck keeps at least one slide. */
export const canDelete = (slides: Slide[]) => slides.length > 1;

/** Insert a copy of the slide at `index` right after it, with a new id. */
export function duplicateSlide(slides: Slide[], index: number): Slide[] {
  if (index < 0 || index >= slides.length || !canDuplicate(slides)) return slides;
  const copy = { ...structuredClone(slides[index]), id: nextSlideId(slides) };
  return [...slides.slice(0, index + 1), copy, ...slides.slice(index + 1)];
}

export function deleteSlide(slides: Slide[], index: number): Slide[] {
  if (index < 0 || index >= slides.length || !canDelete(slides)) return slides;
  return slides.filter((_, i) => i !== index);
}

/** Which slide to select after deleting `index`: the one that took its place, or the new last. */
export function selectionAfterDelete(length: number, index: number): number {
  return Math.max(0, Math.min(index, length - 2));
}

interface ReportLike {
  fallbacks: number[];
  overflowing: { index: number; paths: string[] }[];
  repeats: number[];
}

/**
 * The generation report refers to slides by position. After slides move,
 * get duplicated or deleted, point it at the same slides again (by id);
 * deleted slides drop out and copies aren't flagged.
 */
export function remapReport<R extends ReportLike>(report: R, before: Slide[], after: Slide[]): R {
  const position = new Map(after.map((s, i) => [s.id, i]));
  const map = (i: number) => {
    const id = before[i]?.id;
    return id === undefined ? undefined : position.get(id);
  };
  const indexes = (xs: number[]) => xs.map(map).filter((i): i is number => i !== undefined).sort((a, b) => a - b);
  return {
    ...report,
    fallbacks: indexes(report.fallbacks),
    repeats: indexes(report.repeats),
    overflowing: report.overflowing
      .map((o) => ({ ...o, index: map(o.index) }))
      .filter((o): o is { index: number; paths: string[] } => o.index !== undefined)
      .sort((a, b) => a.index - b.index),
  };
}
