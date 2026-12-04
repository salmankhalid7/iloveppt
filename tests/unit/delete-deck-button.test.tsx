// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DeleteDeckButton } from "@/components/DeleteDeckButton";

const DECK_ID = "11111111-1111-4111-8111-111111111111";

afterEach(cleanup);

describe("DeleteDeckButton", () => {
  it("submits the deck id after the in-page confirmation", async () => {
    const action = vi.fn<(fd: FormData) => Promise<void>>(async () => {});
    const confirmSpy = vi.spyOn(window, "confirm");
    render(<DeleteDeckButton deckId={DECK_ID} deckTitle="Pitch" action={action} />);

    await userEvent.click(screen.getByRole("button", { name: "Delete Pitch" }));
    expect(action).not.toHaveBeenCalled();
    expect(screen.getByText("Delete permanently?")).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Yes, delete" }));
    await waitFor(() => expect(action).toHaveBeenCalledOnce());
    expect((action.mock.calls[0][0] as FormData).get("id")).toBe(DECK_ID);
    // Regression: must not rely on window.confirm, which browsers can suppress.
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it("cancel goes back without deleting", async () => {
    const action = vi.fn<(fd: FormData) => Promise<void>>(async () => {});
    render(<DeleteDeckButton deckId={DECK_ID} deckTitle="Pitch" action={action} />);

    await userEvent.click(screen.getByRole("button", { name: "Delete Pitch" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Delete Pitch" })).toBeTruthy();
    expect(action).not.toHaveBeenCalled();
  });
});
