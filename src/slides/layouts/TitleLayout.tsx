import { Text } from "../editing/Text";
import type { EditHandle } from "../editing/types";
import type { SlideOfType } from "../schema";
import { keepHyphens, typeStyle } from "../text";
import { columns, lineHeightPx, space } from "../tokens";
import { AccentBar, ContentArea, Rule } from "./parts";
import type { LayoutProps } from "./types";

/**
 * Opening slide. Title sits low-centre on the left 9 columns, anchored by an
 * accent bar; presenter and date run along the bottom under a rule.
 */
export function TitleLayout({ slide, edit }: LayoutProps<"title">) {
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
        <Text as="h1" path={["title"]} edit={edit} style={typeStyle("display")}>
          {keepHyphens(slide.title)}
        </Text>
        {slide.subtitle && (
          <Text path={["subtitle"]} edit={edit} style={typeStyle("heading", "muted")}>
            {slide.subtitle}
          </Text>
        )}
      </div>

      <div style={{ marginTop: space(15), display: "flex", flexDirection: "column", gap: space(3) }}>
        <Rule />
        <p style={{ ...typeStyle("label", "muted"), minHeight: lineHeightPx("label") }}>
          {edit ? <EditableMeta slide={slide} edit={edit} /> : meta.join("  ·  ")}
        </p>
      </div>
    </ContentArea>
  );
}

/** Presenter and date as two editable fields on the one line. */
function EditableMeta({ slide, edit }: { slide: SlideOfType<"title">; edit: EditHandle }) {
  const parts = (["presenter", "date"] as const).filter((k) => slide[k]);
  return parts.map((k, i) => (
    <span key={k}>
      {i > 0 && "  ·  "}
      <Text as="span" path={[k]} edit={edit}>
        {slide[k]!}
      </Text>
    </span>
  ));
}
