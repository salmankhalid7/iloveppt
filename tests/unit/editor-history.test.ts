import { describe, expect, it } from "vitest";
import { emptyHistory, HISTORY_LIMIT, push, redo, undo } from "@/editor/history";
import { SlideSchema } from "@/slides/schema";

const deck = (...titles: string[]) => titles.map((t, i) => SlideSchema.parse({ id: `s${i + 1}`, type: "statement", title: t }));
const A = deck("a");
const B = deck("b");
const C = deck("c");

describe("history", () => {
  it("undoes and redoes in order", () => {
    let h = push(emptyHistory(), { slides: A, selectedId: "s1", label: "Edit 1" });
    h = push(h, { slides: B, selectedId: "s1", label: "Edit 2" });
    // Current state is C.
    const u1 = undo(h, { slides: C, selectedId: "s1" })!;
    expect(u1.to.slides).toBe(B);
    const u2 = undo(u1.history, { slides: B, selectedId: "s1" })!;
    expect(u2.to.slides).toBe(A);
    expect(undo(u2.history, { slides: A, selectedId: "s1" })).toBeNull();

    const r1 = redo(u2.history, { slides: A, selectedId: "s1" })!;
    expect(r1.to.slides).toBe(B);
    const r2 = redo(r1.history, { slides: B, selectedId: "s1" })!;
    expect(r2.to.slides).toBe(C);
    expect(redo(r2.history, { slides: C, selectedId: "s1" })).toBeNull();
  });

  it("a new change clears redo", () => {
    let h = push(emptyHistory(), { slides: A, selectedId: "s1", label: "x" });
    h = undo(h, { slides: B, selectedId: "s1" })!.history;
    expect(h.future).toHaveLength(1);
    h = push(h, { slides: A, selectedId: "s1", label: "y" });
    expect(h.future).toHaveLength(0);
  });

  it("keeps the selection and caps its size", () => {
    let h = emptyHistory();
    for (let i = 0; i < HISTORY_LIMIT + 20; i++) h = push(h, { slides: A, selectedId: `s${i}`, label: "" });
    expect(h.past).toHaveLength(HISTORY_LIMIT);
    expect(undo(h, { slides: B, selectedId: "x" })!.to.selectedId).toBe(`s${HISTORY_LIMIT + 19}`);
  });
});
