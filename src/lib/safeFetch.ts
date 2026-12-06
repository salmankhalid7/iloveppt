import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * Fetch a page the user named (brand colours from a website) without letting
 * the server be used against itself or a private network (SSRF): http(s)
 * only, standard ports, every address the name resolves to must be public,
 * redirects re-checked hop by hop, small size and time limits.
 */

export class SafeFetchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SafeFetchError";
  }
}

/** Private, loopback, link-local, CGNAT, multicast and reserved ranges. */
export function isPublicAddress(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const [a, b] = ip.split(".").map(Number);
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 192 && b === 0) return false;
    if (a === 198 && (b === 18 || b === 19)) return false;
    return true;
  }
  if (v === 6) {
    const s = ip.toLowerCase();
    if (s === "::" || s === "::1") return false;
    if (s.startsWith("::ffff:")) return isPublicAddress(s.slice(7));
    if (/^f[cd]/.test(s) || /^fe[89ab]/.test(s) || s.startsWith("ff")) return false;
    return true;
  }
  return false;
}

export async function assertPublicUrl(url: URL): Promise<void> {
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new SafeFetchError("Use a web address starting with http or https.");
  if (url.username || url.password) throw new SafeFetchError("That address can't be used.");
  if (url.port && url.port !== "80" && url.port !== "443") throw new SafeFetchError("That address can't be used.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (addresses.length === 0) throw new SafeFetchError("Couldn't find that website.");
  if (!addresses.every((a) => isPublicAddress(a.address))) throw new SafeFetchError("That address can't be used.");
}

export async function safeFetchText(
  input: string | URL,
  opts: { maxBytes?: number; timeoutMs?: number; maxRedirects?: number; accept?: string } = {},
): Promise<{ url: URL; text: string }> {
  const maxBytes = opts.maxBytes ?? 1_000_000;
  let url = typeof input === "string" ? new URL(input) : input;
  const deadline = AbortSignal.timeout(opts.timeoutMs ?? 6000);
  for (let hop = 0; hop <= (opts.maxRedirects ?? 3); hop++) {
    await assertPublicUrl(url);
    const res = await fetch(url, {
      redirect: "manual",
      signal: deadline,
      headers: { "User-Agent": "iloveppt-brand-colours/1.0", Accept: opts.accept ?? "text/html,text/css;q=0.9,*/*;q=0.1" },
    }).catch(() => {
      throw new SafeFetchError("Couldn't reach that website.");
    });
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get("location");
      if (!next) throw new SafeFetchError("That website redirected nowhere.");
      url = new URL(next, url);
      continue;
    }
    if (!res.ok || !res.body) throw new SafeFetchError(`That website answered with an error (${res.status}).`);
    // Read at most maxBytes.
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (size < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.length;
    }
    await reader.cancel().catch(() => {});
    return { url, text: new TextDecoder().decode(Buffer.concat(chunks).subarray(0, maxBytes)) };
  }
  throw new SafeFetchError("That website redirected too many times.");
}
