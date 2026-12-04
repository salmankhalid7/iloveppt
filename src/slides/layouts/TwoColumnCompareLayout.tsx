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
export function TwoColumnCompareLayout({ slide }: LayoutProps<"two_column_compare">) {
  const sides = [
    { col: slide.left, emphasis: false },
    { col: slide.right, emphasis: true },
  ];
  return (
    <ContentArea>
      <ActionTitle>{slide.title}</ActionTitle>

      <div style={{ marginBlock: "auto", display: "flex", gap: GRID.gutter, alignItems: "stretch" }}>
        {sides.map(({ col, emphasis }, i) => (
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
            <h3 style={typeStyle("heading", emphasis ? "primary" : "muted")}>{col.label}</h3>
            <BulletList items={col.points} marker={emphasis ? "primary" : "muted"} />
          </section>
        ))}
      </div>

      <SourceLine>{slide.source}</SourceLine>
    </ContentArea>
  );
}
