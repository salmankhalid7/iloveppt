import type { CSSProperties, ReactNode } from "react";
import { colorVar, keepHyphens, typeStyle } from "../text";
import { columns, CONTENT, space } from "../tokens";

/** The content area inside the page margins, as a flex column. */
export function ContentArea({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div
      style={{
        position: "absolute",
        left: CONTENT.x,
        top: CONTENT.y,
        width: CONTENT.width,
        height: CONTENT.height,
        display: "flex",
        flexDirection: "column",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/** Short accent bar used to anchor titles. */
export function AccentBar({ color = "primary" }: { color?: "primary" | "accent" | "background" }) {
  return (
    <div
      aria-hidden
      style={{ width: space(10), height: space(1), background: colorVar(color), flexShrink: 0 }}
    />
  );
}

/** Action title at the top of a content slide: 10 columns wide, title type role. */
export function ActionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 style={{ ...typeStyle("title"), width: columns(1, 10).width, flexShrink: 0 }}>
      {typeof children === "string" ? keepHyphens(children) : children}
    </h2>
  );
}

/** Source / footnote line pinned to the bottom of the content area. */
export function SourceLine({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p style={{ ...typeStyle("caption", "muted"), marginTop: "auto", paddingTop: space(3) }}>
      Source: {children}
    </p>
  );
}

/** Thin horizontal rule in the family's rule colour. */
export function Rule({ style }: { style?: CSSProperties }) {
  return (
    <div
      aria-hidden
      style={{ height: "var(--slide-rule-width)", background: colorVar("rule"), flexShrink: 0, ...style }}
    />
  );
}
