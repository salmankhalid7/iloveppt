import "server-only";
import { randomUUID } from "node:crypto";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { brandKits, decks, type BrandKitRow } from "@/db/schema";
import { requireUserId } from "@/lib/auth";
import { deleteStoredFiles } from "@/lib/exportFiles";
import { imageInfo } from "@/lib/imageSize";
import { planFor, PLANS } from "@/lib/plans";
import { getStorage } from "@/lib/storage";
import { brandFromKit, logoUrlFor } from "@/lib/brandStore";
import { HEADING_FONTS, type HeadingFont } from "@/slides/tokens";

export { brandFromKit, logoUrlFor };

/**
 * Brand kits (PLAN.md Phase 5): a user's colours, heading font and logo,
 * applied to a deck on top of its style family. Every query is scoped to the
 * signed-in user.
 */

export const LOGO_MAX_BYTES = 1024 * 1024;
const HEX = /^#[0-9a-fA-F]{6}$/;

export const BrandKitInputSchema = z.object({
  name: z.string().trim().min(1, "Give the kit a name").max(60),
  primary: z.string().regex(HEX, "Use a colour like #1A2B3C").nullable(),
  accent: z.string().regex(HEX, "Use a colour like #1A2B3C").nullable(),
  headingFont: z.enum(Object.keys(HEADING_FONTS) as [HeadingFont, ...HeadingFont[]]).nullable(),
});
export type BrandKitInput = z.infer<typeof BrandKitInputSchema>;

const idSchema = z.uuid();

export interface BrandKitSummary {
  id: string;
  name: string;
  primary: string | null;
  accent: string | null;
  headingFont: HeadingFont | null;
  hasLogo: boolean;
  logoUrl: string | null;
  logoWidth: number | null;
  logoHeight: number | null;
  updatedAt: string;
}

const summary = (k: BrandKitRow): BrandKitSummary => ({
  id: k.id,
  name: k.name,
  primary: k.primary,
  accent: k.accent,
  headingFont: (k.headingFont as HeadingFont | null) ?? null,
  hasLogo: !!k.logoKey,
  logoUrl: logoUrlFor(k),
  logoWidth: k.logoWidth,
  logoHeight: k.logoHeight,
  updatedAt: k.updatedAt.toISOString(),
});

export async function listOwnedBrandKits(): Promise<BrandKitSummary[]> {
  const userId = await requireUserId();
  const rows = await getDb().select().from(brandKits).where(eq(brandKits.userId, userId)).orderBy(desc(brandKits.updatedAt));
  return rows.map(summary);
}

export async function getOwnedBrandKit(id: string): Promise<BrandKitRow | null> {
  if (!idSchema.safeParse(id).success) return null;
  const userId = await requireUserId();
  const [row] = await getDb().select().from(brandKits).where(and(eq(brandKits.id, id), eq(brandKits.userId, userId))).limit(1);
  return row ?? null;
}

export async function createOwnedBrandKit(input: unknown): Promise<{ id: string } | { error: string }> {
  const parsed = BrandKitInputSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const userId = await requireUserId();
  const plan = PLANS[await planFor(userId)];
  const [{ n }] = await getDb().select({ n: count() }).from(brandKits).where(eq(brandKits.userId, userId));
  if (n >= plan.brandKits) {
    return { error: plan.brandKits === 0 ? `Brand kits are part of the Pro plan.` : `The ${plan.name} plan includes ${plan.brandKits} brand kits. Delete one or upgrade.` };
  }
  const [row] = await getDb()
    .insert(brandKits)
    .values({ userId, ...parsed.data })
    .returning({ id: brandKits.id });
  return { id: row.id };
}

export async function updateOwnedBrandKit(id: string, input: unknown): Promise<{ ok: true } | { error: string }> {
  const parsed = BrandKitInputSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const kit = await getOwnedBrandKit(id);
  if (!kit) return { error: "Brand kit not found." };
  await getDb().update(brandKits).set(parsed.data).where(and(eq(brandKits.id, kit.id), eq(brandKits.userId, kit.userId)));
  return { ok: true };
}

/** Delete a kit and its logo file. Decks using it go back to their plain style family. */
export async function deleteOwnedBrandKit(id: string): Promise<boolean> {
  const kit = await getOwnedBrandKit(id);
  if (!kit) return false;
  await getDb().delete(brandKits).where(and(eq(brandKits.id, kit.id), eq(brandKits.userId, kit.userId)));
  if (kit.logoKey) await deleteStoredFiles([kit.logoKey]);
  return true;
}

const EXT = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" } as const;

/** Store a new logo (PNG, JPEG or WebP, checked from the bytes), replacing the old one. */
export async function setOwnedLogo(id: string, bytes: Buffer): Promise<{ ok: true } | { error: string }> {
  if (bytes.length === 0) return { error: "Choose an image file." };
  if (bytes.length > LOGO_MAX_BYTES) return { error: "Logos can be at most 1 MB." };
  const info = imageInfo(bytes);
  if (!info) return { error: "Use a PNG, JPEG or WebP image." };
  const kit = await getOwnedBrandKit(id);
  if (!kit) return { error: "Brand kit not found." };

  const key = `brand-logos/${kit.userId}/${kit.id}-${randomUUID()}.${EXT[info.type]}`;
  await getStorage().put(key, bytes, info.type);
  await getDb()
    .update(brandKits)
    .set({ logoKey: key, logoType: info.type, logoWidth: info.width, logoHeight: info.height })
    .where(and(eq(brandKits.id, kit.id), eq(brandKits.userId, kit.userId)));
  if (kit.logoKey) await deleteStoredFiles([kit.logoKey]);
  return { ok: true };
}

export async function removeOwnedLogo(id: string): Promise<boolean> {
  const kit = await getOwnedBrandKit(id);
  if (!kit) return false;
  await getDb()
    .update(brandKits)
    .set({ logoKey: null, logoType: null, logoWidth: null, logoHeight: null })
    .where(and(eq(brandKits.id, kit.id), eq(brandKits.userId, kit.userId)));
  if (kit.logoKey) await deleteStoredFiles([kit.logoKey]);
  return true;
}

/** Logo bytes for the owner (served by /api/brand-kits/[id]/logo). */
export async function getOwnedLogo(id: string): Promise<{ bytes: Buffer; type: string } | null> {
  const kit = await getOwnedBrandKit(id);
  if (!kit?.logoKey || !kit.logoType) return null;
  return { bytes: await getStorage().get(kit.logoKey), type: kit.logoType };
}

/** Apply a kit to one of the user's decks (null removes it). */
export async function setOwnedDeckBrandKit(deckId: string, kitId: string | null): Promise<{ ok: true } | { error: string }> {
  if (!idSchema.safeParse(deckId).success) return { error: "Deck not found." };
  const userId = await requireUserId();
  if (kitId !== null && !(await getOwnedBrandKit(kitId))) return { error: "Brand kit not found." };
  const [row] = await getDb()
    .update(decks)
    // Not a slide change: keep updatedAt (the editor's version) as it is.
    .set({ brandKitId: kitId, updatedAt: sql`${decks.updatedAt}` })
    .where(and(eq(decks.id, deckId), eq(decks.userId, userId)))
    .returning({ id: decks.id });
  return row ? { ok: true } : { error: "Deck not found." };
}
