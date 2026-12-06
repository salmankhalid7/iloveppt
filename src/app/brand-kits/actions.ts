"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireUserId } from "@/lib/auth";
import {
  createOwnedBrandKit,
  deleteOwnedBrandKit,
  removeOwnedLogo,
  setOwnedLogo,
  updateOwnedBrandKit,
  type BrandKitInput,
} from "@/lib/brandKits";
import { SafeFetchError, safeFetchText } from "@/lib/safeFetch";
import { pickSiteColors, stylesheetLinks, type SiteColors } from "@/lib/siteColors";

export type ActionResult = { ok: true; id?: string } | { ok: false; error: string };

export async function createBrandKit(input: BrandKitInput): Promise<ActionResult> {
  const r = await createOwnedBrandKit(input);
  if ("error" in r) return { ok: false, error: r.error };
  refresh();
  return { ok: true, id: r.id };
}

export async function updateBrandKit(id: string, input: BrandKitInput): Promise<ActionResult> {
  const r = await updateOwnedBrandKit(String(id), input);
  if ("error" in r) return { ok: false, error: r.error };
  refresh();
  return { ok: true };
}

export async function deleteBrandKit(id: string): Promise<ActionResult> {
  const ok = await deleteOwnedBrandKit(String(id));
  refresh();
  return ok ? { ok: true } : { ok: false, error: "Brand kit not found." };
}

export async function uploadLogo(formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("id") ?? "");
  const file = formData.get("logo");
  if (!(file instanceof File)) return { ok: false, error: "Choose an image file." };
  const r = await setOwnedLogo(id, Buffer.from(await file.arrayBuffer()));
  if ("error" in r) return { ok: false, error: r.error };
  refresh();
  return { ok: true };
}

export async function removeLogo(id: string): Promise<ActionResult> {
  const ok = await removeOwnedLogo(String(id));
  refresh();
  return ok ? { ok: true } : { ok: false, error: "Brand kit not found." };
}

const UrlSchema = z
  .string()
  .trim()
  .min(4)
  .max(300)
  .transform((s) => (/^https?:\/\//i.test(s) ? s : `https://${s}`))
  .pipe(z.url({ protocol: /^https?$/ }));

/** Read a website the user names and suggest brand colours from it. */
export async function extractSiteColors(input: string): Promise<{ ok: true; colors: SiteColors } | { ok: false; error: string }> {
  await requireUserId();
  const url = UrlSchema.safeParse(input);
  if (!url.success) return { ok: false, error: "Enter a website address, like example.com." };
  try {
    const page = await safeFetchText(url.data, { maxBytes: 1_000_000 });
    const sheets = await Promise.all(
      stylesheetLinks(page.text, page.url)
        .slice(0, 3)
        .map((u) => safeFetchText(u, { maxBytes: 400_000, timeoutMs: 4000, accept: "text/css" }).then((r) => r.text, () => "")),
    );
    const colors = pickSiteColors(page.text, sheets);
    if (!colors.primary) return { ok: false, error: "Couldn't find brand colours on that page. Pick them by hand instead." };
    return { ok: true, colors };
  } catch (err) {
    if (err instanceof SafeFetchError) return { ok: false, error: err.message };
    console.error("site colours failed", err);
    return { ok: false, error: "Couldn't read that website." };
  }
}
