import { describe, expect, it, vi } from "vitest";
import type { AiDeps } from "@/ai/client";
import { editSchemaFor, proposeScopedEdit, ScopedEditError } from "@/ai/scopedEdit";
import { applyChanges } from "@/editor/aiChanges";
import { toggleFieldLock, toggleSlideLock } from "@/editor/locks";
import { SlideSchema, type Slide } from "@/slides/schema";

const slides: Slide[] = [
  SlideSchema.parse({ id: "s1", type: "title", title: "Warehouse review" }),
  SlideSchema.parse({
    id: "s2",
    type: "three_points",
    title: "Three changes save 18% of costs",
    sourceRefs: [0],
    points: [
      { heading: "Shifts", body: "Plan labour from forecast orders" },
      { heading: "Stock", body: "Clear items idle over a year" },
      { heading: "Equipment", body: "Pool forklifts across sites" },
    ],
  }),
];
const sentences = [{ id: 0, text: "The three changes together save 18% and pay back in 7 months." }];

function fakeDeps(answers: unknown[]) {
  let i = 0;
  const prompts: string[] = [];
  const models: string[] = [];
  const create = vi.fn(async (params: { model: string; messages: { content: string }[] }) => {
    prompts.push(JSON.stringify(params.messages));
    models.push(params.model);
    return {
      model: params.model,
      stop_reason: "end_turn",
      stop_details: null,
      content: [{ type: "text", text: JSON.stringify(answers[Math.min(i++, answers.length - 1)]) }],
      usage: { input_tokens: 500, output_tokens: 60, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
    };
  });
  return { deps: { anthropic: { beta: { messages: { create } } }, logUsage: async () => {} } as unknown as AiDeps, create, prompts, models };
}

const run = (scope: Parameters<typeof proposeScopedEdit>[0]["scope"], deps: AiDeps, deck = slides) =>
  proposeScopedEdit({ userId: "u", slides: deck, scope, instruction: "Make it punchier", sentences }, deps);

describe("proposeScopedEdit", () => {
  it("edits one field and returns it as a change, nothing else", async () => {
    const { deps, prompts, models } = fakeDeps([{ edits: [{ key: "s2/title", text: "Three changes cut costs 18%" }] }]);
    const p = await run({ kind: "field", slideId: "s2", path: ["title"] }, deps);
    expect(p.changes).toEqual([{ slideId: "s2", path: ["title"], label: "Action title", before: slides[1].title, after: "Three changes cut costs 18%" }]);
    // Only the selected field is editable; the rest is read-only context with sources.
    expect(prompts[0]).toContain("key: s2/title");
    expect(prompts[0]).not.toContain("key: s2/points.0.body");
    expect(prompts[0]).toContain("read-only Point text: Plan labour from forecast orders");
    expect(prompts[0]).toContain("source: The three changes together save 18%");
    expect(models[0]).toContain("haiku");
  });

  it("never sends locked fields as editable, and refuses when everything is locked", async () => {
    const locked = [slides[0], toggleFieldLock(slides[1], ["points", 0])];
    const { deps, prompts } = fakeDeps([{ edits: [] }]);
    const p = await run({ kind: "slide", slideId: "s2" }, deps, locked);
    expect(p.lockedCount).toBe(2);
    expect(prompts[0]).not.toContain("key: s2/points.0");
    expect(prompts[0]).toContain("key: s2/points.1.body");

    const allLocked = [slides[0], toggleSlideLock(slides[1])];
    await expect(run({ kind: "slide", slideId: "s2" }, fakeDeps([]).deps, allLocked)).rejects.toThrow(ScopedEditError);
  });

  it("retries when the answer invents a number, then uses the fixed answer", async () => {
    const { deps, create, prompts } = fakeDeps([
      { edits: [{ key: "s2/points.0.body", text: "Plan labour from forecast orders and save 25% per shift" }] },
      { edits: [{ key: "s2/points.0.body", text: "Staff to forecast orders, paying back in 7 months" }] },
    ]);
    const p = await run({ kind: "slide", slideId: "s2" }, deps);
    expect(create).toHaveBeenCalledTimes(2);
    expect(prompts[1]).toContain("25 isn't on the slide or in its sources");
    expect(p.changes.map((c) => c.after)).toEqual(["Staff to forecast orders, paying back in 7 months"]);
  });

  it("uses the strong model for the whole deck and drops unchanged fields", async () => {
    const { deps, models } = fakeDeps([{ edits: [{ key: "s1/title", text: "Warehouse review" }] }]);
    const p = await run({ kind: "deck" }, deps);
    expect(models[0]).toContain("opus");
    expect(p.changes).toEqual([]);
  });

  it("the answer schema only accepts the given keys", () => {
    const schema = editSchemaFor([{ key: "s2/title", slide: slides[1], path: ["title"] }], () => []);
    expect(schema.safeParse({ edits: [{ key: "s2/points.0.body", text: "x" }] }).success).toBe(false);
    expect(schema.safeParse({ edits: [{ key: "s2/title", text: "" }] }).success).toBe(false);
    expect(schema.safeParse({ edits: [{ key: "s2/title", text: "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen" }] }).success).toBe(false);
    expect(schema.safeParse({ edits: [{ key: "s2/title", text: "Costs fall" }] }).success).toBe(true);
  });
});

describe("applyChanges", () => {
  it("applies accepted changes and skips ones whose text changed meanwhile", () => {
    const changes = [
      { slideId: "s2", path: ["title"], label: "Action title", before: "Three changes save 18% of costs", after: "Cut costs 18%" },
      { slideId: "s2", path: ["points", 0, "body"], label: "Point text", before: "old text", after: "New" },
    ];
    const r = applyChanges(slides, changes);
    expect(r).toMatchObject({ applied: 1, stale: 1 });
    expect((r.slides[1] as { title: string }).title).toBe("Cut costs 18%");
    expect(slides[1].title).toBe("Three changes save 18% of costs");
  });
});
