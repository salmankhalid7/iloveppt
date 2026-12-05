import { Text } from "../editing/Text";
import { colorVar, keepHyphens, typeStyle } from "../text";
import { CANVAS, columns, space } from "../tokens";
import { AccentBar, ContentArea } from "./parts";
import type { LayoutProps } from "./types";

/**
 * Full-bleed primary colour with the section title in the background colour.
 * Breaks the deck's rhythm on purpose. Contrast of background-on-primary is
 * enforced by the token tests.
 */
export function SectionDividerLayout({ slide, edit }: LayoutProps<"section_divider">) {
  return (
    <>
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          width: CANVAS.width,
          height: CANVAS.height,
          background: colorVar("primary"),
        }}
      />
      <ContentArea style={{ justifyContent: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: space(4), width: columns(1, 9).width }}>
          {slide.kicker && (
            <Text path={["kicker"]} edit={edit} style={typeStyle("label", "background")}>
              {slide.kicker}
            </Text>
          )}
          <AccentBar color="background" />
          <Text as="h2" path={["title"]} edit={edit} style={typeStyle("display", "background")}>
            {keepHyphens(slide.title)}
          </Text>
        </div>
      </ContentArea>
    </>
  );
}
