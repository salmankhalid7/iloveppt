import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { brandKits, type BrandKitRow } from "@/db/schema";
import { getStorage } from "@/lib/storage";
import type { Hex } from "@/slides/color";
import type { Brand, HeadingFont } from "@/slides/tokens";

/**
 * Session-free brand kit reads (no Clerk), for the export worker and the
 * print page; always scoped by the stored owner id. Owned reads and writes
 * for the signed-in user are in src/lib/brandKits.ts.
 */

/** The app route that serves a kit's logo to its owner; the query string busts caches on change. */
export const logoUrlFor = (kit: Pick<BrandKitRow, "id" | "logoKey">) =>
  kit.logoKey ? `/api/brand-kits/${kit.id}/logo?v=${encodeURIComponent(kit.logoKey.split("/").pop() ?? "")}` : null;

/**
 * The Brand for rendering. "web": the logo loads from the app route (editor,
 * print page in the owner's session). "embed": the logo bytes are inlined as a
 * data: URI (exports, which run without a browser session).
 */
export async function brandFromKit(kit: BrandKitRow, mode: "web" | "embed" | "none"): Promise<Brand> {
  const brand: Brand = {
    primary: (kit.primary as Hex | null) ?? undefined,
    accent: (kit.accent as Hex | null) ?? undefined,
    headingFont: (kit.headingFont as HeadingFont | null) ?? undefined,
  };
  if (mode !== "none" && kit.logoKey && kit.logoType && kit.logoWidth && kit.logoHeight) {
    const url =
      mode === "web" ? logoUrlFor(kit)! : `data:${kit.logoType};base64,${(await getStorage().get(kit.logoKey)).toString("base64")}`;
    brand.logo = { url, width: kit.logoWidth, height: kit.logoHeight };
  }
  return brand;
}


/** A deck's brand for exports: logo bytes inlined. Null when the kit is gone or not the owner's. */
export async function loadBrandForRender(userId: string, kitId: string | null, mode: "embed" | "none" = "embed"): Promise<Brand | undefined> {
  if (!kitId) return undefined;
  const [kit] = await getDb()
    .select()
    .from(brandKits)
    .where(and(eq(brandKits.id, kitId), eq(brandKits.userId, userId)))
    .limit(1);
  return kit ? brandFromKit(kit, mode) : undefined;
}

/** Storage keys of all a user's logos, for account deletion. */
export async function logoKeysFor(userId: string): Promise<string[]> {
  const rows = await getDb().select({ key: brandKits.logoKey }).from(brandKits).where(eq(brandKits.userId, userId));
  return rows.map((r) => r.key).filter((k): k is string => !!k);
}
