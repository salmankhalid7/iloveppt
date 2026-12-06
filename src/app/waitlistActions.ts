"use server";

import { joinWaitlist } from "@/lib/waitlist";

export type WaitlistState = { ok?: boolean; error?: string };

/** Public: join the private-beta waitlist. A hidden "website" field catches simple bots. */
export async function joinWaitlistAction(_prev: WaitlistState, formData: FormData): Promise<WaitlistState> {
  if (String(formData.get("website") ?? "") !== "") return { ok: true };
  const r = await joinWaitlist({ email: String(formData.get("email") ?? ""), source: String(formData.get("source") ?? "landing") });
  return r.ok ? { ok: true } : { error: r.error };
}
