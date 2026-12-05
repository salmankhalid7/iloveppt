"use client";

import { createElement, useState, type CSSProperties, type FocusEvent, type KeyboardEvent } from "react";
import type { EditHandle, TextPath } from "./types";

const read = (el: HTMLElement) => el.innerText;

/**
 * A slide text element made editable. Plain text only, one line: Enter saves,
 * Escape cancels. After a save the element remounts so React and the DOM
 * agree on its text again; text that couldn't be saved stays to be fixed.
 */
export function EditableText({
  as,
  path,
  text,
  style,
  edit,
}: {
  as: string;
  path: TextPath;
  text: string;
  style?: CSSProperties;
  edit: EditHandle;
}) {
  const [version, setVersion] = useState(0);
  const key = path.join(".");

  return createElement(
    as,
    {
      key: version,
      style,
      className: ["slide-editable", edit.isLocked?.(path) && "slide-editable-locked", edit.invalid === key && "slide-editable-invalid"]
        .filter(Boolean)
        .join(" "),
      contentEditable: "plaintext-only",
      suppressContentEditableWarning: true,
      spellCheck: true,
      role: "textbox",
      "aria-label": edit.label(path),
      "aria-invalid": edit.invalid === key || undefined,
      "data-field": key,
      onFocus: () => edit.onFocus(path),
      onInput: (e: FocusEvent<HTMLElement>) => edit.onInput(path, read(e.currentTarget)),
      onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        } else if (e.key === "Escape") {
          e.preventDefault();
          e.currentTarget.dataset.cancelled = "1";
          e.currentTarget.blur();
        }
      },
      onBlur: (e: FocusEvent<HTMLElement>) => {
        const wasCancelled = e.currentTarget.dataset.cancelled === "1";
        delete e.currentTarget.dataset.cancelled;
        if (wasCancelled) edit.onCancel(path);
        const saved = wasCancelled || edit.onCommit(path, read(e.currentTarget));
        if (saved) setVersion((v) => v + 1);
      },
    },
    text,
  );
}
