import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SAMPLE_SLIDES } from "@/slides/fixtures";
import { LAYOUTS } from "@/slides/layouts";
import { placeSlide } from "@/slides/ScaledSlide";
import { SLIDE_TYPES, StyleFamilySchema } from "@/slides/schema";
import { SlideView } from "@/slides/SlideView";
import { STYLE_FAMILIES } from "@/slides/tokens";

describe("SlideView", () => {
  it("has a layout registered for every slide type", () => {
    for (const t of SLIDE_TYPES) expect(LAYOUTS[t]).toBeTypeOf("function");
  });

  for (const family of StyleFamilySchema.options) {
    it.each(SAMPLE_SLIDES.map((s) => [s.type, s] as const))(`renders %s in ${family}`, (_t, slide) => {
      const html = renderToStaticMarkup(<SlideView slide={slide} family={family} />);
      expect(html).toContain(`data-slide-id="${slide.id}"`);
      expect(html).toContain(`data-slide-type="${slide.type}"`);
      expect(html).toContain(`data-style-family="${family}"`);
      // Fixed canvas size and the family's background colour.
      expect(html).toMatch(/width:1920px;height:1080px/);
      expect(html).toContain(`--slide-color-background:${STYLE_FAMILIES[family].colors.background}`);
    });
  }

  it("never puts raw hex colours in layout output except the CSS variables", () => {
    for (const slide of SAMPLE_SLIDES) {
      const html = renderToStaticMarkup(<SlideView slide={slide} family="consulting" />);
      const withoutVars = html.replace(/--slide-[a-z0-9-]+:[^;"]+;?/g, "");
      expect(withoutVars).not.toMatch(/#[0-9a-f]{6}\b/i);
    }
  });
});

describe("placeSlide", () => {
  it("width mode scales to the box width", () => {
    expect(placeSlide(960, 0, "width")).toEqual({ scale: 0.5, x: 0, y: 0 });
    expect(placeSlide(3840, 999, "width").scale).toBe(2);
  });

  it("contain mode fits the tighter side and centres", () => {
    // Wide box: height limits. 540/1080 = 0.5 → slide is 960 wide, centred in 1200.
    expect(placeSlide(1200, 540, "contain")).toEqual({ scale: 0.5, x: 120, y: 0 });
    // Tall box: width limits.
    expect(placeSlide(960, 1000, "contain")).toEqual({ scale: 0.5, x: 0, y: 230 });
  });

  it("handles an unmeasured (zero) box", () => {
    expect(placeSlide(0, 0, "contain")).toEqual({ scale: 0, x: 0, y: 0 });
    expect(placeSlide(960, 0, "contain").scale).toBe(0.5);
  });
});
