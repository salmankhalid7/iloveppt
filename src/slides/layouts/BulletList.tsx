import { Text } from "../editing/Text";
import type { EditHandle, TextPath } from "../editing/types";
import { colorVar, typeStyle } from "../text";
import { lineHeightPx, space, type ColorRole } from "../tokens";

const MARKER = space(1); // 8px square

/** Bullets as real list items with a small square marker centred on the first line. */
export function BulletList({
  items,
  marker = "primary",
  path = [],
  edit,
}: {
  items: string[];
  marker?: ColorRole;
  /** Path of the list in the slide, for editing. */
  path?: TextPath;
  edit?: EditHandle;
}) {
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
          <Text as="span" path={[...path, i]} edit={edit} style={typeStyle("body")}>
            {item}
          </Text>
        </li>
      ))}
    </ul>
  );
}
