import type { Slide } from "@/slides/schema";

/**
 * Undo/redo for the editor (PLAN.md Phase 4). Every change the editor makes
 * goes through `push`; undo and redo move whole-deck snapshots between the
 * two stacks. Pure, so it's easy to test.
 */

export interface Snapshot {
  slides: Slide[];
  selectedId: string;
  /** What the change was, e.g. "Slide 3 deleted". */
  label: string;
}

export interface History {
  past: Snapshot[];
  future: Snapshot[];
}

export const HISTORY_LIMIT = 100;
export const emptyHistory = (): History => ({ past: [], future: [] });

/** Record the state before a change. A new change clears what could be redone. */
export function push(h: History, before: Snapshot): History {
  return { past: [...h.past, before].slice(-HISTORY_LIMIT), future: [] };
}

/** Go back one change; `current` moves to the redo stack. */
export function undo(h: History, current: Omit<Snapshot, "label">): { history: History; to: Snapshot } | null {
  const to = h.past.at(-1);
  if (!to) return null;
  return { history: { past: h.past.slice(0, -1), future: [...h.future, { ...current, label: to.label }] }, to };
}

/** Redo the last undone change; `current` goes back on the undo stack. */
export function redo(h: History, current: Omit<Snapshot, "label">): { history: History; to: Snapshot } | null {
  const to = h.future.at(-1);
  if (!to) return null;
  return { history: { past: [...h.past, { ...current, label: to.label }], future: h.future.slice(0, -1) }, to };
}
