import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/**
 * Short-lived signed links that let the export worker load one user's deck
 * on the print page without a browser session. HMAC-SHA256 over the payload
 * with RENDER_SECRET; the page re-checks ownership with the signed user id.
 */

export const RENDER_TOKEN_TTL_SECONDS = 10 * 60;

const PayloadSchema = z.object({
  deckId: z.uuid(),
  userId: z.string().min(1),
  /** Expiry, seconds since epoch. */
  exp: z.number().int(),
});
export type RenderTokenPayload = z.infer<typeof PayloadSchema>;

function secret(env: Record<string, string | undefined> = process.env): Buffer {
  const s = env.RENDER_SECRET?.trim();
  if (!s || s.length < 32) throw new Error("RENDER_SECRET must be set to at least 32 characters");
  return Buffer.from(s);
}

const b64 = (buf: Buffer) => buf.toString("base64url");
const sign = (body: string, key: Buffer) => createHmac("sha256", key).update(body).digest();

export function createRenderToken(
  deckId: string,
  userId: string,
  opts: { now?: number; ttlSeconds?: number; env?: Record<string, string | undefined> } = {},
): string {
  const now = Math.floor((opts.now ?? Date.now()) / 1000);
  const payload = PayloadSchema.parse({ deckId, userId, exp: now + (opts.ttlSeconds ?? RENDER_TOKEN_TTL_SECONDS) });
  const body = b64(Buffer.from(JSON.stringify(payload)));
  return `${body}.${b64(sign(body, secret(opts.env)))}`;
}

/** The payload if the token is well-formed, correctly signed and unexpired; otherwise null. */
export function verifyRenderToken(
  token: string | undefined,
  opts: { now?: number; env?: Record<string, string | undefined> } = {},
): RenderTokenPayload | null {
  if (!token) return null;
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  let expected: Buffer;
  try {
    expected = sign(body, secret(opts.env));
  } catch {
    return null; // no secret configured: nothing can be verified
  }
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  let parsed;
  try {
    parsed = PayloadSchema.safeParse(JSON.parse(Buffer.from(body, "base64url").toString("utf8")));
  } catch {
    return null;
  }
  if (!parsed.success) return null;
  const now = Math.floor((opts.now ?? Date.now()) / 1000);
  return parsed.data.exp > now ? parsed.data : null;
}
