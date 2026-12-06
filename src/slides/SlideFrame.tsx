import "./fonts";
import type { ReactNode } from "react";
import type { SlideType } from "./schema";
import { colorVar } from "./text";
import { brandOf, CANVAS, familyOf, logoBox, LOGO_SLIDES, styleVars, type Look } from "./tokens";

/**
 * The fixed 1920×1080 slide surface. Sets the family's CSS variables so
 * layouts can use colour roles and fonts without knowing the family.
 */
export function SlideFrame({
  family,
  slideId,
  slideType,
  children,
}: {
  family: Look;
  slideId?: string;
  slideType?: SlideType;
  children: ReactNode;
}) {
  return (
    <div
      data-slide-id={slideId}
      data-slide-type={slideType}
      data-style-family={familyOf(family)}
      style={{
        ...styleVars(family),
        position: "relative",
        width: CANVAS.width,
        height: CANVAS.height,
        overflow: "hidden",
        background: colorVar("background"),
        color: colorVar("text"),
        fontFamily: "var(--slide-font-body)",
        fontKerning: "normal",
        textRendering: "geometricPrecision",
        WebkitFontSmoothing: "antialiased",
      }}
    >
      {children}
      <BrandLogoMark look={family} slideType={slideType} />
    </div>
  );
}

/** The brand's logo, top right, on the title and closing slides. */
function BrandLogoMark({ look, slideType }: { look: Look; slideType?: SlideType }) {
  const logo = brandOf(look)?.logo;
  if (!logo || !slideType || !LOGO_SLIDES.includes(slideType)) return null;
  const box = logoBox(logo);
  // eslint-disable-next-line @next/next/no-img-element -- fixed-size slide canvas, not a responsive page image
  return <img src={logo.url} alt="" style={{ position: "absolute", left: box.x, top: box.y, width: box.w, height: box.h, objectFit: "contain" }} />;
}
