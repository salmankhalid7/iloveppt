import { colorVar, typeStyle } from "../text";
import { lineHeightPx, space, type ColorRole } from "../tokens";

const MARKER = space(1); // 8px square

/** Bullets as real list items with a small square marker centred on the first line. */
export function BulletList({ items, marker = "primary" }: { items: string[]; marker?: ColorRole }) {
  return (
    <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: space(3) }}>
      {items.map((item, i) => (
        <li key={i} style={{ display: "flex", gap: space(3), alignItems: "flex-start" }}>
          <span
            aria-hidden
            style={{
              width: MARKER,
              height: MARKER,
              flexShrink: 0,
              marginTop: (lineHeightPx("body") - MARKER) / 2,
              background: colorVar(marker),
            }}
          />
          <span style={typeStyle("body")}>{item}</span>
        </li>
      ))}
    </ul>
  );
}
