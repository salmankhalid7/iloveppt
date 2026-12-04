import { colorVar, typeStyle } from "../text";
import { CONTENT, space } from "../tokens";
import type { Slide } from "../schema";

/**
 * Stand-in used until a slide type gets its real layout (Phase 1 layout tasks).
 * Shows the type and title so decks still render end to end.
 */
// Props written out (not LayoutProps<SlideType>) so it is assignable to every
// LayoutComponent<T> in the registry.
export function PlaceholderLayout({ slide }: { slide: Slide }) {
  const title = "title" in slide && slide.title ? slide.title : slide.type === "quote" ? slide.quote : "";
  return (
    <div
      style={{
        position: "absolute",
        left: CONTENT.x,
        top: CONTENT.y,
        width: CONTENT.width,
        height: CONTENT.height,
        display: "flex",
        flexDirection: "column",
        gap: space(3),
      }}
    >
      <p style={typeStyle("label", "muted")}>{slide.type.replaceAll("_", " ")} · layout coming soon</p>
      <h2 style={typeStyle("title")}>{title}</h2>
      <div style={{ marginTop: "auto", height: space(1), width: space(12), background: colorVar("primary") }} />
    </div>
  );
}
