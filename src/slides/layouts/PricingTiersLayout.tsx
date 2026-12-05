import { Text } from "../editing/Text";
import { colorVar, typeStyle } from "../text";
import { CONTENT, GRID, space } from "../tokens";
import { BulletList } from "./BulletList";
import { ActionTitle, ContentArea, SourceLine } from "./parts";
import type { LayoutProps } from "./types";

export const PLAN_PAD = space(6);
export const planWidth = (n: number) => (CONTENT.width - (n - 1) * GRID.gutter) / n;

/**
 * 2–3 plans side by side, equal height. The recommended plan sits on the
 * surface colour with a primary top border; the others get a plain rule.
 */
export function PricingTiersLayout({ slide, edit }: LayoutProps<"pricing_tiers">) {
  const w = planWidth(slide.tiers.length);
  return (
    <ContentArea>
      <ActionTitle edit={edit}>{slide.title}</ActionTitle>
      <div style={{ marginBlock: "auto", display: "flex", gap: GRID.gutter, alignItems: "stretch" }}>
        {slide.tiers.map((tier, i) => {
          const pick = slide.highlight === i;
          return (
            <section
              key={i}
              style={{
                width: w,
                flexShrink: 0,
                display: "flex",
                flexDirection: "column",
                gap: space(3),
                padding: PLAN_PAD,
                background: pick ? colorVar("surface") : undefined,
                borderRadius: "var(--slide-radius)",
                borderTop: `${space(1)}px solid ${colorVar(pick ? "primary" : "rule")}`,
              }}
            >
              <Text as="h3" path={["tiers", i, "name"]} edit={edit} style={typeStyle("label", pick ? "primary" : "muted")}>
                {tier.name}
              </Text>
              <Text path={["tiers", i, "price"]} edit={edit} style={{ ...typeStyle("title", pick ? "primary" : "text"), whiteSpace: "nowrap" }}>
                {tier.price}
              </Text>
              {tier.period && (
                <Text path={["tiers", i, "period"]} edit={edit} style={typeStyle("caption", "muted")}>
                  {tier.period}
                </Text>
              )}
              <div style={{ marginTop: space(2) }}>
                <BulletList items={tier.features} marker={pick ? "primary" : "muted"} path={["tiers", i, "features"]} edit={edit} />
              </div>
            </section>
          );
        })}
      </div>
      <SourceLine edit={edit}>{slide.source}</SourceLine>
    </ContentArea>
  );
}
