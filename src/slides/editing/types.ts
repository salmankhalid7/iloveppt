/**
 * Hooks for inline editing. Layouts take an optional `edit` handle; without
 * one (thumbnails, print, screenshots, exports) they render exactly as before.
 */
export type TextPath = (string | number)[];

export interface EditHandle {
  onFocus(path: TextPath): void;
  onInput(path: TextPath, text: string): void;
  /** Return false when the text couldn't be saved: it stays on screen to fix. */
  onCommit(path: TextPath, text: string): boolean;
  onCancel(path: TextPath): void;
  /** Accessible name for a field. */
  label(path: TextPath): string;
  /** Locked against AI edits (shown with a different outline). */
  isLocked?(path: TextPath): boolean;
  /** Path key ("points.1.body") of a field holding text that wasn't saved. */
  invalid?: string;
}
