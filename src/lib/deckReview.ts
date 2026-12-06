import "server-only";
import { verifySlide, type SlideVerification } from "@/ai/grounding";
import type { Sentence } from "@/ai/sentences";
import { findOverflows, pathKey } from "@/slides/fit";
import type { Slide } from "@/slides/schema";
import type { Look } from "@/slides/tokens";

/** A text field that needs more lines than its layout has room for. */
export interface FitNote {
  path: string;
  lines: number;
  maxLines: number;
  wordTooWide: boolean;
}

/**
 * What the editor flags per slide, worked out on the server (the fit check
 * needs the real font files): text that doesn't fit and, when the deck has
 * a source document, numbers not found in the cited sentences.
 */
export interface DeckReview {
  overflow: Record<string, FitNote[]>;
  /** Null when there's no source document to check against. */
  checks: Record<string, SlideVerification> | null;
}

export function reviewSlides(slides: Slide[], family: Look, sentences: Sentence[] | null): DeckReview {
  const overflow: DeckReview["overflow"] = {};
  for (const slide of slides) {
    const notes = findOverflows(slide, family).map((o) => ({
      path: pathKey(o.path),
      lines: o.lines,
      maxLines: o.maxLines,
      wordTooWide: o.wordTooWide,
    }));
    if (notes.length) overflow[slide.id] = notes;
  }
  return {
    overflow,
    checks: sentences ? Object.fromEntries(slides.map((s) => [s.id, verifySlide(s, sentences)])) : null,
  };
}
