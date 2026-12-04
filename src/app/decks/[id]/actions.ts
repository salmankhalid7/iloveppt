"use server";

import { redirect } from "next/navigation";
import { deleteOwnedDeck } from "@/lib/decks";

/** Delete from the deck page itself, then go back to the dashboard. */
export async function deleteDeckAndLeave(formData: FormData) {
  await deleteOwnedDeck(String(formData.get("id") ?? ""));
  redirect("/dashboard");
}
