import "./fonts";
import type { ReactNode } from "react";
import type { SlideType, StyleFamily } from "./schema";
import { colorVar } from "./text";
import { CANVAS, styleVars } from "./tokens";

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
  family: StyleFamily;
  slideId?: string;
  slideType?: SlideType;
  children: ReactNode;
}) {
  return (
    <div
      data-slide-id={slideId}
      data-slide-type={slideType}
      data-style-family={family}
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
    </div>
  );
}
