import { getOwnedLogo } from "@/lib/brandKits";

/** A brand kit's logo, for its owner only (the editor shows it on slides). */
export async function GET(_req: Request, ctx: RouteContext<"/api/brand-kits/[id]/logo">) {
  const { id } = await ctx.params;
  const logo = await getOwnedLogo(id);
  if (!logo) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(logo.bytes), {
    headers: {
      "Content-Type": logo.type,
      "Content-Length": String(logo.bytes.length),
      // The URL changes with every new logo (?v=), so it can be cached privately.
      "Cache-Control": "private, max-age=86400, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
