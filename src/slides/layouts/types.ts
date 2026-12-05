import type { ComponentType } from "react";
import type { SlideOfType, SlideType } from "../schema";
import type { EditHandle } from "../editing/types";
import type { StyleTokens } from "../tokens";

export interface LayoutProps<T extends SlideType = SlideType> {
  slide: SlideOfType<T>;
  /** The family's tokens, for layouts that need values CSS variables can't give (e.g. chart colours). */
  style: StyleTokens;
  /** Inline editing in the editor; absent everywhere else. */
  edit?: EditHandle;
}

export type LayoutComponent<T extends SlideType = SlideType> = ComponentType<LayoutProps<T>>;

/** Every slide type must have a layout: the compiler enforces it. */
export type LayoutRegistry = { [T in SlideType]: LayoutComponent<T> };
