import { LAYOUTS } from "./layouts";
import type { EditHandle } from "./editing/types";
import type { LayoutComponent } from "./layouts/types";
import type { Slide, StyleFamily } from "./schema";
import { SlideFrame } from "./SlideFrame";
import { getStyle } from "./tokens";

/**
 * Renders one slide at its native 1920×1080 size. Wrap in <ScaledSlide> to fit
 * it on screen; render it bare for screenshots and PDF export.
 */
export function SlideView({ slide, family, edit }: { slide: Slide; family: StyleFamily; edit?: EditHandle }) {
  const Layout = LAYOUTS[slide.type] as LayoutComponent;
  return (
    <SlideFrame family={family} slideId={slide.id} slideType={slide.type}>
      <Layout slide={slide} style={getStyle(family)} edit={edit} />
    </SlideFrame>
  );
}
