"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { BetaAccessError } from "@/lib/beta";
import { createDeckFromSample, deleteOwnedDeck } from "@/lib/decks";

/** Copy a sample deck into the user's decks and open it. */
export async function startFromSample(formData: FormData) {
  let id: string;
  try {
    id = await createDeckFromSample(String(formData.get("slug") ?? ""));
  } catch (err) {
    if (err instanceof BetaAccessError) redirect("/dashboard?beta=waitlist");
    throw err;
  }
  redirect(`/decks/${id}`);
}

/** Permanently delete one of the user's decks (ownership checked in deleteOwnedDeck). */
export async function deleteDeck(formData: FormData) {
  await deleteOwnedDeck(String(formData.get("id") ?? ""));
  refresh();
}
