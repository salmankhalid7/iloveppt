import type { DeckContent } from "@/slides/schema";
import { SlideView } from "@/slides/SlideView";
import { CANVAS } from "@/slides/tokens";

/**
 * Every slide at full 1920×1080, one per printed page. The PDF exporter waits
 * for the data-print-ready marker, then prints with Chromium.
 */
export function PrintDeck({ deck }: { deck: DeckContent }) {
  return (
    <>
      {deck.slides.map((slide, i) => (
        <div
          key={slide.id}
          style={{
            width: CANVAS.width,
            height: CANVAS.height,
            overflow: "hidden",
            breakInside: "avoid",
            // A break after the last slide would add a blank final page.
            breakAfter: i < deck.slides.length - 1 ? "page" : "auto",
          }}
        >
          <SlideView slide={slide} family={deck.styleFamily} />
        </div>
      ))}
      <div data-print-ready={deck.slides.length} hidden />
    </>
  );
}
