import { Text } from "../editing/Text";
import { colorVar, typeStyle } from "../text";
import { columns, GRID, space } from "../tokens";
import { ActionTitle, ContentArea, SourceLine } from "./parts";
import type { LayoutProps } from "./types";

/** Nested circles, largest first; decoration sized on the 8px grid. */
export const MARKET_CIRCLES = [space(64), space(44), space(24)] as const;
export const MARKET_TEXT = columns(6, 7);
const FILLS = ["surface", "accent", "primary"] as const;
const VALUE_COLORS = ["muted", "accent", "primary"] as const;

/**
 * TAM / SAM / SOM: three nested circles on the left (bottom-aligned, like a
 * target narrowing down) and the three numbers with labels on the right.
 */
export function MarketSizeLayout({ slide, edit }: LayoutProps<"market_size">) {
  const outer = MARKET_CIRCLES[0];
  return (
    <ContentArea>
      <ActionTitle edit={edit}>{slide.title}</ActionTitle>
      <div style={{ marginBlock: "auto", display: "flex", alignItems: "center", gap: GRID.gutter }}>
        <div aria-hidden style={{ position: "relative", width: columns(1, 5).width, height: outer, flexShrink: 0 }}>
          {MARKET_CIRCLES.map((d, i) => (
            <div
              key={i}
              style={{
                position: "absolute",
                left: (outer - d) / 2,
                top: outer - d,
                width: d,
                height: d,
                borderRadius: "50%",
                background: colorVar(FILLS[i]),
              }}
            />
          ))}
        </div>
        <ol style={{ width: MARKET_TEXT.width, flexShrink: 0, margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: space(5) }}>
          {slide.tiers.map((tier, i) => (
            <li key={i} style={{ display: "flex", flexDirection: "column", gap: space(1) }}>
              <Text path={["tiers", i, "value"]} edit={edit} style={{ ...typeStyle("title", VALUE_COLORS[i]), whiteSpace: "nowrap" }}>
                {tier.value}
              </Text>
              <Text as="h3" path={["tiers", i, "label"]} edit={edit} style={typeStyle("heading")}>
                {tier.label}
              </Text>
              {tier.detail && (
                <Text path={["tiers", i, "detail"]} edit={edit} style={typeStyle("body", "muted")}>
                  {tier.detail}
                </Text>
              )}
            </li>
          ))}
        </ol>
      </div>
      <SourceLine edit={edit}>{slide.source}</SourceLine>
    </ContentArea>
  );
}
