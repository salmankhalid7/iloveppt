import { variantOf } from "../layoutSelect";
import { colorVar, keepHyphens, typeStyle } from "../text";
import { CANVAS, columns, space } from "../tokens";
import { AccentBar, ContentArea, SourceLine } from "./parts";
import type { LayoutProps } from "./types";

/**
 * One big sentence, vertically centred, with an optional supporting line.
 * "emphasis" sets it on the surface colour in the primary colour, so two
 * statements in a row don't look identical. Primary-on-surface contrast is
 * enforced by the token tests.
 */
export function StatementLayout({ slide }: LayoutProps<"statement">) {
  const emphasis = variantOf(slide) === "emphasis";
  return (
    <>
      {emphasis && (
        <div
          aria-hidden
          style={{ position: "absolute", inset: 0, width: CANVAS.width, height: CANVAS.height, background: colorVar("surface") }}
        />
      )}
      <ContentArea>
        <div
          style={{
            marginBlock: "auto",
            display: "flex",
            flexDirection: "column",
            gap: space(5),
            width: columns(1, 10).width,
          }}
        >
          <AccentBar color={emphasis ? "primary" : "accent"} />
          <h2 style={typeStyle("display", emphasis ? "primary" : "text")}>{keepHyphens(slide.title)}</h2>
          {slide.support && (
            <p style={{ ...typeStyle("heading", "muted"), width: columns(1, 8).width }}>{slide.support}</p>
          )}
        </div>
        <SourceLine>{slide.source}</SourceLine>
      </ContentArea>
    </>
  );
}
