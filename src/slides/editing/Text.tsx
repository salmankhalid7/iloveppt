import { createElement, type CSSProperties } from "react";
import { EditableText } from "./EditableText";
import type { EditHandle, TextPath } from "./types";

type Tag = "p" | "h1" | "h2" | "h3" | "span" | "li" | "blockquote";

/**
 * One text field of a slide. Without `edit` it is a plain element (identical
 * markup to before editing existed); with it, the text is editable in place.
 */
export function Text({
  as = "p",
  path,
  children,
  style,
  edit,
}: {
  as?: Tag;
  path: TextPath;
  /** The text as shown (may contain U+2011 from keepHyphens). */
  children: string;
  style?: CSSProperties;
  edit?: EditHandle;
}) {
  if (!edit) return createElement(as, { style }, children);
  return <EditableText as={as} path={path} text={children} style={style} edit={edit} />;
}
