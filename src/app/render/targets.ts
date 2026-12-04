import { SAMPLE_SLIDES } from "@/slides/fixtures";
import { SAMPLE_DECKS } from "@/slides/samples";
import { StyleFamilySchema, type Slide, type StyleFamily } from "@/slides/schema";

export interface RenderTarget {
  /** URL path of the bare slide page. */
  path: string;
  /** File-name friendly id, e.g. "pitch-03-chart_takeaway". */
  name: string;
  slide: Slide;
  family: StyleFamily;
}

const pad = (i: number) => String(i + 1).padStart(2, "0");

/** Every sample-deck slide, in its deck's own style. */
export const DECK_TARGETS: RenderTarget[] = SAMPLE_DECKS.flatMap(({ slug, deck }) =>
  deck.slides.map((slide, i) => ({
    path: `/render/deck/${slug}/${i}`,
    name: `deck-${slug}-${pad(i)}-${slide.type}`,
    slide,
    family: deck.styleFamily,
  })),
);

/** Every gallery fixture in every style family. */
export const GALLERY_TARGETS: RenderTarget[] = StyleFamilySchema.options.flatMap((family) =>
  SAMPLE_SLIDES.map((slide, i) => ({
    path: `/render/gallery/${family}/${i}`,
    name: `gallery-${family}-${pad(i)}-${slide.type}`,
    slide,
    family,
  })),
);

export const ALL_TARGETS = [...DECK_TARGETS, ...GALLERY_TARGETS];

export function findTarget(path: string): RenderTarget | undefined {
  return ALL_TARGETS.find((t) => t.path === path);
}

/** "/render/deck/pitch/3" → { slug: "pitch", index: "3" } style params for generateStaticParams. */
export function paramsOf(targets: RenderTarget[], keys: [string, string]) {
  return targets.map((t) => {
    const [, , , a, b] = t.path.split("/");
    return { [keys[0]]: a, [keys[1]]: b };
  });
}
