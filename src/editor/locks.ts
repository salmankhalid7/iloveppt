import { editablePaths, pathKey, type FieldPath } from "@/editor/fields";
import type { Slide } from "@/slides/schema";

/**
 * Locked elements (PLAN.md Phase 4 + §7 scoped AI edit). A lock keeps a field
 * (or a whole slide, "*") away from AI changes: locked text is never sent to
 * the AI as editable. The user can still edit it by hand.
 */

export const WHOLE_SLIDE = "*";

const locks = (slide: Slide) => slide.locked ?? [];

/** True for a field covered by a lock on itself, a parent ("points.1"), or the whole slide. */
export function isLocked(slide: Slide, path: FieldPath): boolean {
  const key = pathKey(path);
  return locks(slide).some((l) => l === WHOLE_SLIDE || l === key || key.startsWith(`${l}.`));
}

export const isSlideLocked = (slide: Slide) => locks(slide).includes(WHOLE_SLIDE);

function withLocks(slide: Slide, next: string[]): Slide {
  const copy = { ...slide } as Slide;
  if (next.length) copy.locked = [...new Set(next)];
  else delete copy.locked;
  return copy;
}

/** Lock or unlock one field. */
export function toggleFieldLock(slide: Slide, path: FieldPath): Slide {
  const key = pathKey(path);
  return withLocks(slide, locks(slide).includes(key) ? locks(slide).filter((l) => l !== key) : [...locks(slide), key]);
}

/** Lock or unlock the whole slide (unlocking the slide keeps field locks). */
export function toggleSlideLock(slide: Slide): Slide {
  return withLocks(slide, isSlideLocked(slide) ? locks(slide).filter((l) => l !== WHOLE_SLIDE) : [...locks(slide), WHOLE_SLIDE]);
}

/**
 * Keep locks pointing at the same text after `before` became `after` (a
 * bullet removed shifts the later ones up; a removed field drops its lock;
 * a layout change keeps only locks whose field still exists).
 */
export function carryLocks(before: Slide, after: Slide, removed?: FieldPath): Slide {
  let next = locks(before);
  if (removed && typeof removed.at(-1) === "number") {
    const parent = pathKey(removed.slice(0, -1));
    const gone = removed.at(-1) as number;
    next = next.flatMap((l) => {
      if (!l.startsWith(`${parent}.`)) return [l];
      const [head, ...rest] = l.slice(parent.length + 1).split(".");
      const i = Number(head);
      if (!Number.isInteger(i) || i < gone) return [l];
      if (i === gone) return [];
      return [[parent, i - 1, ...rest].join(".")];
    });
  } else if (removed) {
    const key = pathKey(removed);
    next = next.filter((l) => l !== key && !l.startsWith(`${key}.`));
  }
  const valid = new Set(editablePaths(after).map(pathKey));
  const exists = (l: string) => l === WHOLE_SLIDE || [...valid].some((k) => k === l || k.startsWith(`${l}.`));
  return withLocks(after, next.filter(exists));
}
