import { AiOutputError, AiRefusalError, type AiDeps } from "@/ai/client";
import { proposeScopedEdit, ScopedEditError, type EditScope } from "@/ai/scopedEdit";
import type { Sentence } from "@/ai/sentences";
import { applyChanges } from "@/editor/aiChanges";
import { arrangeDeck } from "@/slides/layoutSelect";
import type { Slide } from "@/slides/schema";
import type { Look } from "@/slides/tokens";
import { checkDeck, type Issue, type IssueKind } from "./checks";
import { visionReview } from "./vision";

/**
 * The quality-check loop (PLAN.md §7 stage 6): check (code + optional
 * vision), fix what can be fixed, check again; at most `maxRounds` fix
 * rounds. Text fixes go through the scoped AI edit, so locked text is never
 * touched and every limit and the "no new numbers" rule still hold. Layout
 * repeats are fixed in code. Contrast, font size and unverified numbers are
 * reported, not fixed (tokens and sources decide those).
 */

export const MAX_ROUNDS = 2;
/** AI fix calls per round, to keep the cost of one check bounded. */
export const MAX_FIXES_PER_ROUND = 12;

const TEXT_FIXES: Partial<Record<IssueKind, (i: Issue) => string>> = {
  overflow: (i) => `Shorten this text so it fits its space (${i.message}) Keep the meaning and every number.`,
  out_of_bounds: () => "Shorten the text on this slide so everything fits inside the margins. Keep the meaning and every number.",
  overlap: () => "Shorten the text on this slide so nothing overlaps. Keep the meaning and every number.",
  duplicate: (i) => `${i.message} Rephrase it so it adds something new, or say it more briefly.`,
  no_focal_point: (i) => i.message,
  crowded: (i) => i.message,
  misaligned: (i) => i.message,
  off_topic: (i) => i.message,
};

export const isFixable = (i: Issue) => i.kind === "layout_repeat" || i.kind in TEXT_FIXES;

export interface QualityResult {
  slides: Slide[];
  /** Issues still there after the last round. */
  issues: Issue[];
  rounds: number;
  /** Changes applied (text edits plus layout switches). */
  fixed: number;
  costUsd: number;
}

export async function qualityLoop(
  input: {
    userId: string;
    slides: Slide[];
    look: Look;
    sentences: Sentence[] | null;
    /**
     * Renders slides to PNG for the vision check; omit to run code checks
     * only. Returning null skips vision for that round (e.g. a renderer that
     * can only show the saved deck runs on the first round only).
     */
    render?: (slides: Slide[]) => Promise<Buffer[] | null>;
    maxRounds?: number;
  },
  deps?: AiDeps,
): Promise<QualityResult> {
  let slides = input.slides;
  let costUsd = 0;
  let fixed = 0;
  let rounds = 0;

  const check = async () => {
    const issues = checkDeck(slides, input.look, input.sentences);
    const images = input.render ? await input.render(slides) : null;
    if (!images) return issues;
    const vision = await visionReview({ userId: input.userId, slides, images }, deps);
    costUsd += vision.costUsd;
    return [...issues, ...vision.issues];
  };

  let issues = await check();
  while (rounds < (input.maxRounds ?? MAX_ROUNDS) && issues.some(isFixable)) {
    rounds++;
    let changed = 0;

    if (issues.some((i) => i.kind === "layout_repeat")) {
      const arranged = arrangeDeck(slides.map((s) => (s.locked?.includes("*") ? s : ({ ...s, variant: undefined } as Slide))));
      const switched = arranged.slides.filter((s, i) => JSON.stringify(s) !== JSON.stringify(slides[i])).length;
      if (switched) {
        slides = arranged.slides;
        changed += switched;
      }
    }

    // One AI fix per field (or per slide for slide-wide problems), most serious first.
    const seen = new Set<string>();
    const todo = issues
      .filter((i) => i.kind in TEXT_FIXES)
      .sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "error" ? -1 : 1))
      .filter((i) => {
        const key = `${i.slideId}/${i.path ?? "*"}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, MAX_FIXES_PER_ROUND);

    for (const issue of todo) {
      const slide = slides.find((s) => s.id === issue.slideId);
      if (!slide) continue;
      const scope: EditScope = issue.path
        ? { kind: "field", slideId: slide.id, path: issue.path.split(".").map((p) => (/^\d+$/.test(p) ? Number(p) : p)) }
        : { kind: "slide", slideId: slide.id };
      try {
        const proposal = await proposeScopedEdit(
          { userId: input.userId, slides, scope, instruction: TEXT_FIXES[issue.kind]!(issue), sentences: input.sentences },
          deps,
        );
        costUsd += proposal.costUsd;
        const applied = applyChanges(slides, proposal.changes);
        slides = applied.slides;
        changed += applied.applied;
      } catch (err) {
        // Locked, or the model couldn't do it within the rules: leave it for the user.
        if (!(err instanceof ScopedEditError || err instanceof AiOutputError || err instanceof AiRefusalError)) throw err;
      }
    }

    fixed += changed;
    if (changed === 0) break;
    issues = await check();
  }
  return { slides, issues, rounds, fixed, costUsd: Number(costUsd.toFixed(6)) };
}
