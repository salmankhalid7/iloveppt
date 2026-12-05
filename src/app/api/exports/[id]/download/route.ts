import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { decks } from "@/db/schema";
import type { ExportFormat } from "@/jobs/exportJob";
import { CONTENT_TYPES } from "@/jobs/exportJob";
import { downloadFilename, getOwnedExport } from "@/lib/exports";
import { contentDisposition, getStorage } from "@/lib/storage";

/**
 * Download a finished export. Ownership is checked here on every click; R2
 * files are then served through a 5-minute signed link, local dev files are
 * streamed directly.
 */
export async function GET(_req: Request, ctx: RouteContext<"/api/exports/[id]/download">) {
  const { id } = await ctx.params;
  const row = await getOwnedExport(id);
  if (!row || row.status !== "done" || !row.storageKey) return new Response("Not found", { status: 404 });

  const [deck] = await getDb()
    .select({ title: decks.title })
    .from(decks)
    .where(and(eq(decks.id, row.deckId), eq(decks.userId, row.userId)))
    .limit(1);
  const format = row.format as ExportFormat;
  const filename = downloadFilename(deck?.title ?? "deck", format);

  const storage = getStorage();
  const url = await storage.downloadUrl(row.storageKey, filename);
  if (url) return Response.redirect(url, 302);

  const body = await storage.get(row.storageKey);
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": CONTENT_TYPES[format],
      "Content-Disposition": contentDisposition(filename),
      "Content-Length": String(body.length),
      "Cache-Control": "private, no-store",
    },
  });
}
