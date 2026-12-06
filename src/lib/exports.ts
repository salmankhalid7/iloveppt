import "server-only";
import { planFor, PLANS } from "@/lib/plans";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { exportsTable, type ExportRow } from "@/db/schema";
import type { ExportFormat } from "@/jobs/exportJob";
import { deckIdSchema as uuidSchema, getOwnedDeck, requireUserId } from "@/lib/auth";

/** A problem the user can fix; `message` is safe to show. */
export class ExportError extends Error {}

/** Simple per-user limit on exports waiting or running at once. */
export const MAX_ACTIVE_EXPORTS = 4;

/** Create a queued export for one of the signed-in user's ready decks. */
export async function requestExport(deckId: string, format: ExportFormat): Promise<{ userId: string; exportId: string }> {
  const userId = await requireUserId();
  const deck = await getOwnedDeck(deckId);
  if (!deck) throw new ExportError("Deck not found.");
  if (deck.status !== "ready" || deck.slides.length === 0) throw new ExportError("This deck isn't ready to export yet.");
  if (format === "pptx" && !PLANS[await planFor(userId)].pptx) {
    throw new ExportError("PowerPoint export is part of the Pro plan. PDF export is free.");
  }

  const db = getDb();
  const active = await db
    .select({ id: exportsTable.id })
    .from(exportsTable)
    .where(and(eq(exportsTable.userId, userId), inArray(exportsTable.status, ["queued", "running"])));
  if (active.length >= MAX_ACTIVE_EXPORTS) throw new ExportError("A few exports are already running. Try again in a moment.");

  const [row] = await db.insert(exportsTable).values({ deckId: deck.id, userId, format }).returning({ id: exportsTable.id });
  return { userId, exportId: row.id };
}

/** The export if the signed-in user owns it. */
export async function getOwnedExport(exportId: string): Promise<ExportRow | null> {
  const userId = await requireUserId();
  const id = uuidSchema.safeParse(exportId);
  if (!id.success) return null;
  const [row] = await getDb()
    .select()
    .from(exportsTable)
    .where(and(eq(exportsTable.id, id.data), eq(exportsTable.userId, userId)))
    .limit(1);
  return row ?? null;
}

/** The latest export of each format for one of the user's decks. */
export async function latestOwnedExports(deckId: string): Promise<Partial<Record<ExportFormat, ExportRow>>> {
  const userId = await requireUserId();
  const id = uuidSchema.safeParse(deckId);
  if (!id.success) return {};
  const rows = await getDb()
    .select()
    .from(exportsTable)
    .where(and(eq(exportsTable.deckId, id.data), eq(exportsTable.userId, userId)))
    .orderBy(desc(exportsTable.createdAt))
    .limit(20);
  const out: Partial<Record<ExportFormat, ExportRow>> = {};
  for (const r of rows) if (!out[r.format as ExportFormat]) out[r.format as ExportFormat] = r;
  return out;
}

/** "Q3 board update.pptx": safe on every OS, readable. */
export function downloadFilename(title: string, format: ExportFormat): string {
  const base = title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-").replace(/\s+/g, " ").trim().slice(0, 100) || "deck";
  return `${base}.${format}`;
}
