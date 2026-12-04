import { keepHyphens, typeStyle } from "../text";
import { columns, lineHeightPx, space } from "../tokens";
import { AccentBar, ContentArea, Rule } from "./parts";
import type { LayoutProps } from "./types";

/**
 * Opening slide. Title sits low-centre on the left 9 columns, anchored by an
 * accent bar; presenter and date run along the bottom under a rule.
 */
export function TitleLayout({ slide }: LayoutProps<"title">) {
  const meta = [slide.presenter, slide.date].filter(Boolean);
  return (
    <ContentArea>
      <div
        style={{
          marginTop: "auto",
          display: "flex",
          flexDirection: "column",
          gap: space(5),
          width: columns(1, 9).width,
        }}
      >
        <AccentBar />
        <h1 style={typeStyle("display")}>{keepHyphens(slide.title)}</h1>
        {slide.subtitle && <p style={typeStyle("heading", "muted")}>{slide.subtitle}</p>}
      </div>

      <div style={{ marginTop: space(15), display: "flex", flexDirection: "column", gap: space(3) }}>
        <Rule />
        <p style={{ ...typeStyle("label", "muted"), minHeight: lineHeightPx("label") }}>
          {meta.join("  ·  ")}
        </p>
      </div>
    </ContentArea>
  );
}
