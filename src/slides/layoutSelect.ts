import { countWords, VARIANTS, type Slide, type SlideOfType } from "./schema";

/**
 * Stage 4: layout selector (PLAN.md §7). Pure code, no AI.
 *
 * Each slide type has one or more layout variants. The variant is chosen from
 * the amount of content (a long stat value can't sit beside points; a long
 * quote can't be set at display size), and a deck pass avoids showing the
 * same layout twice in a row. The editor, PNG renderer and PPTX exporter all
 * call `resolveVariant`, so they always agree.
 */

export type VariantType = keyof typeof VARIANTS;
export type Variant = (typeof VARIANTS)[VariantType][number];

/** big_stat values longer than this can't sit beside the points. */
export const BIG_STAT_SIDE_MAX_CHARS = 5;
/** Quotes up to this many words are set at display size. */
export const QUOTE_LARGE_MAX_WORDS = 18;
/** three_points columns are ~540px wide: beyond these, use full-width rows. */
export const THREE_POINTS_COLUMN_MAX = { headingWords: 4, bodyWords: 12 } as const;

const hasVariants = (slide: Slide): slide is Extract<Slide, { type: VariantType }> => slide.type in VARIANTS;

/** Variants whose space fits this slide's content, roomiest-last. */
export function fittingVariants(slide: Slide): Variant[] {
  switch (slide.type) {
    case "big_stat": {
      const fitsSide = slide.stat.value.length <= BIG_STAT_SIDE_MAX_CHARS && (slide.points?.length ?? 0) > 0;
      return fitsSide ? ["side", "stacked"] : ["stacked"];
    }
    case "quote":
      return countWords(slide.quote) <= QUOTE_LARGE_MAX_WORDS ? ["large", "standard"] : ["standard"];
    case "three_points": {
      const fitsColumns = slide.points.every(
        (p) =>
          countWords(p.heading) <= THREE_POINTS_COLUMN_MAX.headingWords &&
          countWords(p.body) <= THREE_POINTS_COLUMN_MAX.bodyWords,
      );
      return fitsColumns ? ["columns", "rows"] : ["rows"];
    }
    case "statement":
      return ["plain", "emphasis"];
    default:
      return [];
  }
}

/** The variant the content calls for when nobody has chosen one. */
export function defaultVariant(slide: Slide): Variant | undefined {
  return fittingVariants(slide)[0];
}

/** The variant to render: a stored choice if it still fits, otherwise the default. */
export function resolveVariant<T extends Slide>(slide: T): Variant | undefined {
  if (!hasVariants(slide)) return undefined;
  const fits = fittingVariants(slide);
  return slide.variant && fits.includes(slide.variant) ? slide.variant : fits[0];
}

/** Narrowed helper for layout components. */
export function variantOf<T extends VariantType>(slide: SlideOfType<T>): (typeof VARIANTS)[T][number] {
  return resolveVariant(slide as Slide) as (typeof VARIANTS)[T][number];
}

/** What a viewer perceives as "the same layout". */
export function layoutKey(slide: Slide): string {
  const v = resolveVariant(slide);
  return v ? `${slide.type}:${v}` : slide.type;
}

export interface ArrangedDeck {
  slides: Slide[];
  /** Indexes of slides that still repeat the previous slide's layout (for the quality check). */
  repeats: number[];
}

/**
 * Fix each slide's variant, switching to another fitting variant where the
 * previous slide already uses the same layout. Variants someone chose on
 * purpose (stored on the slide) are kept.
 */
export function arrangeDeck(slides: Slide[]): ArrangedDeck {
  const out: Slide[] = [];
  const repeats: number[] = [];
  slides.forEach((slide, i) => {
    let next = slide;
    if (hasVariants(slide)) {
      const fits = fittingVariants(slide);
      const chosen = slide.variant && fits.includes(slide.variant) ? slide.variant : undefined;
      const prevKey = i > 0 ? layoutKey(out[i - 1]) : null;
      const pick =
        chosen ??
        fits.find((v) => `${slide.type}:${v}` !== prevKey) ??
        fits[0];
      next = { ...slide, variant: pick } as Slide;
    }
    if (i > 0 && layoutKey(next) === layoutKey(out[i - 1])) repeats.push(i);
    out.push(next);
  });
  return { slides: out, repeats };
}
