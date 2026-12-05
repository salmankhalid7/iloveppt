import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { deckVersions } from "@/db/schema";
import { getOwnedDeck } from "@/lib/auth";
import { MAX_VERSIONS, VERSION_REASONS, type VersionReason, type VersionSummary } from "@/lib/versionStore";
import { SlidesSchema, type Slide } from "@/slides/schema";

export type { VersionReason, VersionSummary };

/** Version history reads for the signed-in user (writes are in versionStore.ts). */

const firstTitle = (slides: Slide[]) => {
  const t = slides[0] && "title" in slides[0] ? slides[0].title : undefined;
  return t ?? "Untitled";
};

/** Newest first. */
export async function listOwnedVersions(deckId: string): Promise<VersionSummary[]> {
  const deck = await getOwnedDeck(deckId);
  if (!deck) return [];
  const rows = await getDb()
    .select()
    .from(deckVersions)
    .where(and(eq(deckVersions.deckId, deck.id), eq(deckVersions.userId, deck.userId)))
    .orderBy(desc(deckVersions.createdAt))
    .limit(MAX_VERSIONS);
  return rows.flatMap((r) => {
    const slides = SlidesSchema.safeParse(r.slides);
    if (!slides.success) return [];
    return [
      {
        id: r.id,
        reason: (VERSION_REASONS as readonly string[]).includes(r.reason) ? (r.reason as VersionReason) : "manual",
        createdAt: r.createdAt.toISOString(),
        slideCount: slides.data.length,
        firstTitle: firstTitle(slides.data),
      },
    ];
  });
}

/** A version's slides, if the signed-in user owns its deck. */
export async function getOwnedVersionSlides(deckId: string, versionId: string): Promise<Slide[] | null> {
  if (!z.uuid().safeParse(versionId).success) return null;
  const deck = await getOwnedDeck(deckId);
  if (!deck) return null;
  const [row] = await getDb()
    .select({ slides: deckVersions.slides, deckId: deckVersions.deckId })
    .from(deckVersions)
    .where(and(eq(deckVersions.id, versionId), eq(deckVersions.deckId, deck.id), eq(deckVersions.userId, deck.userId)))
    .limit(1);
  if (!row) return null;
  const slides = SlidesSchema.safeParse(row.slides);
  return slides.success && slides.data.length > 0 ? slides.data : null;
}
