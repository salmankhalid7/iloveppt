import { keepHyphens, typeStyle } from "../text";
import { columns, space } from "../tokens";
import { AccentBar, ContentArea, SourceLine } from "./parts";
import type { LayoutProps } from "./types";

/** One big sentence, vertically centred, with an optional supporting line. */
export function StatementLayout({ slide }: LayoutProps<"statement">) {
  return (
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
        <AccentBar color="accent" />
        <h2 style={typeStyle("display")}>{keepHyphens(slide.title)}</h2>
        {slide.support && (
          <p style={{ ...typeStyle("heading", "muted"), width: columns(1, 8).width }}>{slide.support}</p>
        )}
      </div>
      <SourceLine>{slide.source}</SourceLine>
    </ContentArea>
  );
}
