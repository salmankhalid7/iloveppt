import { Text } from "../editing/Text";
import { colorVar, typeStyle } from "../text";
import { columns, GRID, space } from "../tokens";
import { BulletList } from "./BulletList";
import { ActionTitle, ContentArea, SourceLine } from "./parts";
import type { LayoutProps } from "./types";

const HALF = columns(1, 6).width;

/**
 * Before/after or us/them. Two 6-column halves; the right side is the one we
 * argue for, so it gets the primary colour and a surface panel.
 */
export function TwoColumnCompareLayout({ slide, edit }: LayoutProps<"two_column_compare">) {
  const sides = [
    { col: slide.left, emphasis: false, side: "left" },
    { col: slide.right, emphasis: true, side: "right" },
  ];
  return (
    <ContentArea>
      <ActionTitle edit={edit}>{slide.title}</ActionTitle>

      <div style={{ marginBlock: "auto", display: "flex", gap: GRID.gutter, alignItems: "stretch" }}>
        {sides.map(({ col, emphasis, side }, i) => (
          <section
            key={i}
            style={{
              width: HALF,
              flexShrink: 0,
              display: "flex",
              flexDirection: "column",
              gap: space(4),
              padding: space(6),
              background: emphasis ? colorVar("surface") : undefined,
              borderRadius: "var(--slide-radius)",
              borderTop: `${space(1)}px solid ${colorVar(emphasis ? "primary" : "rule")}`,
            }}
          >
            <Text as="h3" path={[side, "label"]} edit={edit} style={typeStyle("heading", emphasis ? "primary" : "muted")}>
              {col.label}
            </Text>
            <BulletList items={col.points} marker={emphasis ? "primary" : "muted"} path={[side, "points"]} edit={edit} />
          </section>
        ))}
      </div>

      <SourceLine edit={edit}>{slide.source}</SourceLine>
    </ContentArea>
  );
}
