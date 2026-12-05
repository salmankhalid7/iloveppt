import { describe, expect, it, vi } from "vitest";
import { Autosaver, type AutosaveState, type SaveOutcome } from "@/editor/autosave";
import { SlideSchema, type Slide } from "@/slides/schema";

const deck = (t: string): Slide[] => [SlideSchema.parse({ id: "s1", type: "statement", title: t })];
const title = (s: Slide[]) => (s[0] as { title: string }).title;

function setup(results: (SaveOutcome | Error)[]) {
  const calls: { title: string; version: string; snapshot?: string }[] = [];
  const states: AutosaveState[] = [];
  const timers: (() => void)[] = [];
  let release: (() => void) | null = null;
  let hold = false;
  let n = 0;
  const saver = new Autosaver({
    version: "v0",
    save: async (slides, version, snapshot) => {
      calls.push({ title: title(slides), version, snapshot });
      if (hold) await new Promise<void>((r) => (release = r));
      const r = results[Math.min(n++, results.length - 1)];
      if (r instanceof Error) throw r;
      return r;
    },
    onState: (s) => states.push(s),
    setTimer: (fn) => timers.push(fn),
  });
  return {
    saver,
    calls,
    states,
    timers,
    holdNext: () => (hold = true),
    releaseHeld: async () => {
      hold = false;
      release?.();
      await vi.waitFor(() => {});
    },
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("Autosaver", () => {
  it("saves in order with the version each save returns", async () => {
    const t = setup([{ ok: true, updatedAt: "v1" }, { ok: true, updatedAt: "v2" }]);
    t.saver.queue(deck("a"));
    await flush();
    t.saver.queue(deck("b"));
    await flush();
    expect(t.calls).toEqual([
      { title: "a", version: "v0", snapshot: undefined },
      { title: "b", version: "v1", snapshot: undefined },
    ]);
    expect(t.states.at(-1)).toBe("saved");
    expect(t.saver.unsaved).toBe(false);
  });

  it("collapses changes made during a save into one, keeping a snapshot request", async () => {
    const t = setup([{ ok: true, updatedAt: "v1" }, { ok: true, updatedAt: "v2" }]);
    t.holdNext();
    t.saver.queue(deck("a"));
    t.saver.queue(deck("b"), "ai_edit");
    t.saver.queue(deck("c"));
    expect(t.saver.unsaved).toBe(true);
    await t.releaseHeld();
    await flush();
    expect(t.calls.map((c) => [c.title, c.snapshot])).toEqual([
      ["a", undefined],
      ["c", "ai_edit"],
    ]);
  });

  it("retries after a network error with the newest state", async () => {
    const t = setup([new Error("offline"), { ok: true, updatedAt: "v1" }]);
    t.saver.queue(deck("a"), "restore");
    await flush();
    expect(t.states.at(-1)).toBe("retrying");
    t.saver.queue(deck("b"));
    expect(t.calls).toHaveLength(1); // waits for the retry
    t.timers[0]();
    await flush();
    expect(t.calls[1]).toEqual({ title: "b", version: "v0", snapshot: "restore" });
    expect(t.states.at(-1)).toBe("saved");
  });

  it("stops on a conflict and ignores later changes", async () => {
    const t = setup([{ ok: false, reason: "conflict" }]);
    t.saver.queue(deck("a"));
    await flush();
    t.saver.queue(deck("b"));
    await flush();
    expect(t.calls).toHaveLength(1);
    expect(t.states.at(-1)).toBe("conflict");
    expect(t.saver.blocked).toBe(true);
    expect(t.saver.unsaved).toBe(false);
  });

  it("retryNow skips the wait", async () => {
    const t = setup([new Error("offline"), { ok: true, updatedAt: "v1" }]);
    t.saver.queue(deck("a"));
    await flush();
    t.saver.retryNow();
    await flush();
    expect(t.calls).toHaveLength(2);
    expect(t.states.at(-1)).toBe("saved");
  });
});
