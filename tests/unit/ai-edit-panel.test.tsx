// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SlideSchema } from "@/slides/schema";

const proposeEdit = vi.fn();
vi.mock("@/app/decks/[id]/actions", () => ({ proposeEdit: (...a: unknown[]) => proposeEdit(...a) }));
const { AiEditPanel } = await import("@/app/decks/[id]/AiEditPanel");

const slide = SlideSchema.parse({ id: "s2", type: "statement", title: "Three changes save 18% of costs", support: "Mostly labour" });
afterEach(() => {
  cleanup();
  proposeEdit.mockReset();
});

describe("AiEditPanel", () => {
  it("sends the clicked field as the scope and shows the answer as a diff to accept", async () => {
    proposeEdit.mockResolvedValue({
      ok: true,
      proposal: {
        changes: [
          { slideId: "s2", path: ["title"], label: "Statement", before: "Three changes save 18% of costs", after: "Three changes cut costs 18%" },
          { slideId: "s2", path: ["support"], label: "Supporting line", before: "Mostly labour", after: "Mainly labour" },
        ],
        lockedCount: 1,
        costUsd: 0.001,
        promptVersion: "v",
      },
    });
    const onAccept = vi.fn();
    render(<AiEditPanel deckId="d" slides={[slide]} slide={slide} slideNumber={1} fieldPath={["title"]} disabled={false} onAccept={onAccept} />);

    await userEvent.click(screen.getByRole("button", { name: "Make it punchier" }));
    expect(proposeEdit).toHaveBeenCalledWith({ deckId: "d", scope: { kind: "field", slideId: "s2", path: ["title"] }, instruction: "Make it punchier" });

    expect(await screen.findByText("save 18% of")).toBeTruthy();
    expect(screen.getByText("save 18% of").tagName).toBe("DEL");
    expect(screen.getByText("cut").tagName).toBe("INS");
    expect(screen.getByText("1 locked field was left alone.")).toBeTruthy();

    // Untick the second change, accept the first only.
    await userEvent.click(screen.getByRole("checkbox", { name: "Keep the change to slide 1 supporting line" }));
    await userEvent.click(screen.getByRole("button", { name: "Accept 1 of 2" }));
    expect(onAccept).toHaveBeenCalledWith([expect.objectContaining({ path: ["title"] })]);
  });

  it("falls back to the slide when no field was clicked, and shows errors", async () => {
    proposeEdit.mockResolvedValue({ ok: false, message: "AI edits aren't set up on this server yet (no AI key)." });
    render(<AiEditPanel deckId="d" slides={[slide]} slide={slide} slideNumber={1} fieldPath={null} disabled={false} onAccept={() => {}} />);
    await userEvent.type(screen.getByRole("textbox", { name: "How should the AI change it?" }), "Translate to French");
    await userEvent.click(screen.getByRole("button", { name: "Suggest edit" }));
    expect(proposeEdit).toHaveBeenCalledWith(expect.objectContaining({ scope: { kind: "slide", slideId: "s2" } }));
    expect((await screen.findByRole("alert")).textContent).toContain("no AI key");
  });

  it("can target the whole deck", async () => {
    proposeEdit.mockResolvedValue({ ok: true, proposal: { changes: [], lockedCount: 0, costUsd: 0, promptVersion: "v" } });
    render(<AiEditPanel deckId="d" slides={[slide]} slide={slide} slideNumber={1} fieldPath={null} disabled={false} onAccept={() => {}} />);
    await userEvent.click(screen.getByRole("radio", { name: "Whole deck" }));
    await userEvent.click(screen.getByRole("button", { name: "Fix grammar and spelling" }));
    expect(proposeEdit).toHaveBeenCalledWith(expect.objectContaining({ scope: { kind: "deck" } }));
    expect(await screen.findByText(/didn't suggest any changes/)).toBeTruthy();
  });
});
