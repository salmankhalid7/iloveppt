import { describe, expect, it, vi } from "vitest";
import type { AiDeps } from "@/ai/client";
import { toggleFieldLock } from "@/editor/locks";
import { qualityLoop } from "@/quality/loop";
import { visionSchemaFor } from "@/quality/vision";
import { SlideSchema, type Slide } from "@/slides/schema";

const LONG = "Our enterprise customers renewed at record rates across every single region this year";
const deck = (): Slide[] => [
  SlideSchema.parse({ id: "s1", type: "title", title: "Q3 review" }),
  SlideSchema.parse({ id: "s2", type: "statement", title: LONG }),
];

/** A fake model: answers by what each request asks for. */
function fakeDeps(answer: (system: string, prompt: string) => unknown) {
  const calls: { system: string; images: number }[] = [];
  const create = vi.fn(async (params: { model: string; system: { text: string }[]; messages: { content: unknown }[] }) => {
    const content = params.messages[0].content;
    const prompt = typeof content === "string" ? content : (content as { type: string; text?: string }[]).find((c) => c.type === "text")!.text!;
    const images = typeof content === "string" ? 0 : (content as { type: string }[]).filter((c) => c.type === "image").length;
    calls.push({ system: params.system[0].text, images });
    return {
      model: params.model,
      stop_reason: "end_turn",
      stop_details: null,
      content: [{ type: "text", text: JSON.stringify(answer(params.system[0].text, prompt)) }],
      usage: { input_tokens: 400, output_tokens: 50, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
    };
  });
  return { deps: { anthropic: { beta: { messages: { create } } }, logUsage: async () => {} } as unknown as AiDeps, calls };
}

const shorten = () => ({ edits: [{ key: "s2/title", text: "Enterprise renewals hit a record in every region" }] });

describe("qualityLoop", () => {
  it("fixes overflowing text through a scoped edit and checks again", async () => {
    const { deps, calls } = fakeDeps(() => shorten());
    const r = await qualityLoop({ userId: "u", slides: deck(), look: "consulting", sentences: null }, deps);
    expect(r).toMatchObject({ rounds: 1, fixed: 1, issues: [] });
    expect((r.slides[1] as { title: string }).title).toBe("Enterprise renewals hit a record in every region");
    expect(calls).toHaveLength(1);
  });

  it("never touches locked text: the issue is reported instead", async () => {
    const slides = deck();
    slides[1] = toggleFieldLock(slides[1], ["title"]);
    const { deps, calls } = fakeDeps(() => shorten());
    const r = await qualityLoop({ userId: "u", slides, look: "consulting", sentences: null }, deps);
    expect(calls).toHaveLength(0);
    expect(r.issues).toEqual([expect.objectContaining({ slideId: "s2", kind: "overflow" })]);
    expect(r.slides[1]).toBe(slides[1]);
  });

  it("stops after two rounds even if the model keeps failing to fix it", async () => {
    let n = 0;
    const { deps } = fakeDeps(() => ({ edits: [{ key: "s2/title", text: `${LONG.split(" ").slice(0, 13).join(" ")} ${n++}` }] }));
    const r = await qualityLoop({ userId: "u", slides: deck(), look: "consulting", sentences: null }, deps);
    expect(r.rounds).toBe(2);
    expect(r.issues.map((i) => i.kind)).toContain("overflow");
  });

  it("sends rendered slides to the vision check and fixes what it reports", async () => {
    const slides = [deck()[0], SlideSchema.parse({ id: "s2", type: "closing_ask", title: "Approve the pilot", points: ["One", "Two", "Three"] })];
    let visionRound = 0;
    const { deps, calls } = fakeDeps((system) => {
      if (system.includes("review rendered presentation slides")) {
        return visionRound++ === 0 ? { slides: [{ number: 2, issues: [{ problem: "crowded", field: "points.2", detail: "Cut the third point to one word" }] }] } : { slides: [] };
      }
      return { edits: [{ key: "s2/points.2", text: "Go" }] };
    });
    const render = vi.fn(async (s: Slide[]) => s.map(() => Buffer.from("png")));
    const r = await qualityLoop({ userId: "u", slides, look: "consulting", sentences: null, render }, deps);
    expect(render).toHaveBeenCalledTimes(2);
    expect(calls[0].images).toBe(2);
    expect(r).toMatchObject({ rounds: 1, fixed: 1, issues: [] });
    expect((r.slides[1] as { points: string[] }).points[2]).toBe("Go");
  });

  it("the vision answer may only name listed slides and fields", () => {
    const schema = visionSchemaFor(deck(), [1, 2]);
    expect(schema.safeParse({ slides: [{ number: 3, issues: [] }] }).success).toBe(false);
    expect(schema.safeParse({ slides: [{ number: 2, issues: [{ problem: "crowded", field: "nope", detail: "Cut it" }] }] }).success).toBe(false);
    expect(schema.safeParse({ slides: [{ number: 2, issues: [{ problem: "crowded", field: "title", detail: "Cut it" }] }] }).success).toBe(true);
  });
});
