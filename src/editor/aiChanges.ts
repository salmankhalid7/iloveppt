import { applyField, getField, type FieldPath } from "@/editor/fields";
import type { Slide } from "@/slides/schema";

/** One field the AI proposes to change (src/ai/scopedEdit.ts), shown as a diff. */
export interface ProposedChange {
  slideId: string;
  path: FieldPath;
  label: string;
  before: string;
  after: string;
}

/**
 * Apply accepted changes to the editor's current slides. A change whose
 * field no longer holds the text it was based on (edited meanwhile) is
 * skipped rather than overwriting newer work.
 */
export function applyChanges(slides: Slide[], changes: ProposedChange[]): { slides: Slide[]; applied: number; stale: number } {
  let next = slides;
  let applied = 0;
  let stale = 0;
  for (const c of changes) {
    const i = next.findIndex((s) => s.id === c.slideId);
    if (i === -1 || getField(next[i], c.path) !== c.before) {
      stale++;
      continue;
    }
    const r = applyField(next[i], c.path, c.after);
    if (!r.ok) {
      stale++;
      continue;
    }
    next = next.map((s, j) => (j === i ? r.slide : s));
    applied++;
  }
  return { slides: next, applied, stale };
}
