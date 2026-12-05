import { describe, expect, it } from "vitest";
import { diffWords } from "@/editor/diff";

describe("diffWords", () => {
  it("marks removed and added words, keeping shared ones", () => {
    expect(diffWords("Three changes save 18% of costs", "Three changes cut costs 18%")).toEqual([
      { kind: "same", text: "Three changes" },
      { kind: "removed", text: "save 18% of" },
      { kind: "added", text: "cut" },
      { kind: "same", text: "costs" },
      { kind: "added", text: "18%" },
    ]);
  });

  it("handles empty sides", () => {
    expect(diffWords("", "New text")).toEqual([{ kind: "added", text: "New text" }]);
    expect(diffWords("Old", "")).toEqual([{ kind: "removed", text: "Old" }]);
  });
});
