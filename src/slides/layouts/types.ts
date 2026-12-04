import type { ComponentType } from "react";
import type { SlideOfType, SlideType } from "../schema";
import type { StyleTokens } from "../tokens";

export interface LayoutProps<T extends SlideType = SlideType> {
  slide: SlideOfType<T>;
  /** The family's tokens, for layouts that need values CSS variables can't give (e.g. chart colours). */
  style: StyleTokens;
}

export type LayoutComponent<T extends SlideType = SlideType> = ComponentType<LayoutProps<T>>;

/** Every slide type must have a layout: the compiler enforces it. */
export type LayoutRegistry = { [T in SlideType]: LayoutComponent<T> };
