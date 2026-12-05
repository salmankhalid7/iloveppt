import { getOwnedExport } from "@/lib/exports";

/** Export status for the deck page to poll. Owner only. */
export async function GET(_req: Request, ctx: RouteContext<"/api/exports/[id]">) {
  const { id } = await ctx.params;
  const row = await getOwnedExport(id);
  if (!row) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(
    { id: row.id, format: row.format, status: row.status, error: row.error, sizeBytes: row.sizeBytes },
    { headers: { "Cache-Control": "no-store" } },
  );
}
