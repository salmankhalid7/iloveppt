import { describe, expect, it } from "vitest";
import { applyField } from "@/editor/fields";
import { layoutOptions } from "@/editor/layouts";
import { carryLocks, isLocked, isSlideLocked, toggleFieldLock, toggleSlideLock } from "@/editor/locks";
import { SlideSchema, type Slide } from "@/slides/schema";

const closing = SlideSchema.parse({ id: "s9", type: "closing_ask", title: "Start the pilot", points: ["One", "Two", "Three"], contact: "a@b.co" });
const tp = SlideSchema.parse({
  id: "s4",
  type: "three_points",
  title: "Three moves",
  points: [
    { heading: "Hire", body: "Two engineers" },
    { heading: "Ship", body: "The beta" },
    { heading: "Sell", body: "To ten customers" },
  ],
});

describe("locks", () => {
  it("locks a field, its children, or the whole slide", () => {
    const a = toggleFieldLock(tp, ["points", 1]);
    expect(isLocked(a, ["points", 1, "body"])).toBe(true);
    expect(isLocked(a, ["points", 10, "body"])).toBe(false);
    expect(isLocked(a, ["title"])).toBe(false);
    const b = toggleSlideLock(a);
    expect(isSlideLocked(b)).toBe(true);
    expect(isLocked(b, ["title"])).toBe(true);
    // Unlocking the slide keeps the field lock; unlocking the field removes the key.
    expect(toggleSlideLock(b).locked).toEqual(["points.1"]);
    expect("locked" in toggleFieldLock(a, ["points", 1])).toBe(false);
    expect(SlideSchema.safeParse(b).success).toBe(true);
  });

  it("follows bullets when one before them is removed", () => {
    const locked = toggleFieldLock(toggleFieldLock(closing, ["points", 2]), ["points", 0]);
    const r = applyField(locked, ["points", 1], "");
    expect(r.ok && r.slide.locked).toEqual(["points.1", "points.0"]);
    const r2 = applyField(locked, ["points", 0], "");
    expect(r2.ok && r2.slide.locked).toEqual(["points.1"]);
  });

  it("drops the lock of a removed optional field", () => {
    const locked = toggleFieldLock(closing, ["contact"]);
    const r = applyField(locked, ["contact"], "");
    expect(r.ok && "locked" in r.slide).toBe(false);
  });

  it("keeps locks across a layout change where the field still exists", () => {
    const locked = toggleFieldLock(toggleFieldLock(tp, ["title"]), ["points", 2, "body"]);
    const tl = layoutOptions(locked).find((o) => o.slide.type === "timeline")!.slide;
    expect(tl.locked).toEqual(["title"]);
    expect(carryLocks(locked, { ...locked } as Slide).locked).toEqual(["title", "points.2.body"]);
  });
});
