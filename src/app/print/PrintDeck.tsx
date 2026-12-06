import type { DeckContent } from "@/slides/schema";
import type { Brand } from "@/slides/tokens";
import { SlideView } from "@/slides/SlideView";
import { CANVAS, CONTENT, TYPE } from "@/slides/tokens";

/**
 * Every slide at full 1920×1080, one per printed page. The PDF exporter waits
 * for the data-print-ready marker, then prints with Chromium.
 */
export function PrintDeck({ deck }: { deck: DeckContent & { brand?: Brand; watermark?: boolean } }) {
  const look = deck.brand ? { family: deck.styleFamily, brand: deck.brand } : deck.styleFamily;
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
          <div style={{ position: "relative" }}>
            <SlideView slide={slide} family={look} />
            {deck.watermark && <Watermark />}
          </div>
        </div>
      ))}
      <div data-print-ready={deck.slides.length} hidden />
    </>
  );
}

/** Free-plan exports carry a small credit line in the bottom-right margin. */
function Watermark() {
  return (
    <span
      data-watermark
      style={{
        position: "absolute",
        right: CANVAS.width - CONTENT.x - CONTENT.width,
        bottom: (CANVAS.height - CONTENT.y - CONTENT.height) / 2 - TYPE.caption.size / 2,
        fontFamily: '"Inter", Arial, sans-serif',
        fontSize: TYPE.caption.size,
        lineHeight: 1,
        color: "#6B7280",
        background: "rgba(255,255,255,0.85)",
        padding: "4px 8px",
        borderRadius: 4,
      }}
    >
      Made with iloveppt.app
    </span>
  );
}
