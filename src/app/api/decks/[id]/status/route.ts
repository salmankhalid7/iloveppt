import { getOwnedDeckStatus } from "@/lib/generation";

/** Polled by the progress screen. Only the deck's owner gets an answer. */
export async function GET(_req: Request, ctx: RouteContext<"/api/decks/[id]/status">) {
  const { id } = await ctx.params;
  const status = await getOwnedDeckStatus(id);
  if (!status) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(status, { headers: { "Cache-Control": "no-store" } });
}
