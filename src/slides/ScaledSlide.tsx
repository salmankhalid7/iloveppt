"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { CANVAS } from "./tokens";

export type FitMode = "width" | "contain";

export interface SlidePlacement {
  scale: number;
  x: number;
  y: number;
}

/**
 * How to place a 1920×1080 slide in a box.
 * - "width": fill the width (the box takes a 16:9 height).
 * - "contain": fit inside width AND height, centred (presenting, editor canvas).
 */
export function placeSlide(boxWidth: number, boxHeight: number, mode: FitMode): SlidePlacement {
  if (boxWidth <= 0) return { scale: 0, x: 0, y: 0 };
  if (mode === "width" || boxHeight <= 0) return { scale: boxWidth / CANVAS.width, x: 0, y: 0 };
  const scale = Math.min(boxWidth / CANVAS.width, boxHeight / CANVAS.height);
  return {
    scale,
    x: (boxWidth - CANVAS.width * scale) / 2,
    y: (boxHeight - CANVAS.height * scale) / 2,
  };
}

/**
 * Shows a full-size slide scaled to its container. The slide is always laid out
 * at 1920×1080 and only visually scaled, so text wraps exactly as in exports.
 */
export function ScaledSlide({
  children,
  fit = "width",
  className,
}: {
  children: ReactNode;
  fit?: FitMode;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<SlidePlacement | null>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const update = () => setPlacement(placeSlide(el.clientWidth, el.clientHeight, fit));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [fit]);

  return (
    <div
      ref={box}
      className={className}
      style={{
        position: "relative",
        width: "100%",
        ...(fit === "width" ? { aspectRatio: `${CANVAS.width} / ${CANVAS.height}` } : { height: "100%" }),
        overflow: "hidden",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: placement?.x ?? 0,
          top: placement?.y ?? 0,
          width: CANVAS.width,
          height: CANVAS.height,
          transformOrigin: "0 0",
          transform: `scale(${placement?.scale ?? 0})`,
          // Hidden until measured, so there's no flash of a giant slide.
          visibility: placement ? "visible" : "hidden",
        }}
      >
        {children}
      </div>
    </div>
  );
}
