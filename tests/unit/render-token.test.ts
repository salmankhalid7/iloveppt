import { describe, expect, it } from "vitest";
import { createRenderToken, RENDER_TOKEN_TTL_SECONDS, verifyRenderToken } from "@/lib/renderToken";

const env = { RENDER_SECRET: "a".repeat(40) };
const DECK = "11111111-1111-4111-8111-111111111111";
const NOW = Date.parse("2026-12-05T12:00:00Z");

describe("render tokens", () => {
  it("round-trips deck and owner while unexpired", () => {
    const token = createRenderToken(DECK, "user_a", { env, now: NOW });
    expect(verifyRenderToken(token, { env, now: NOW + 60_000 })).toEqual({
      deckId: DECK,
      userId: "user_a",
      exp: NOW / 1000 + RENDER_TOKEN_TTL_SECONDS,
    });
  });

  it("expires after the TTL", () => {
    const token = createRenderToken(DECK, "user_a", { env, now: NOW });
    expect(verifyRenderToken(token, { env, now: NOW + (RENDER_TOKEN_TTL_SECONDS + 1) * 1000 })).toBeNull();
  });

  it("rejects a token whose payload was changed (e.g. another user id)", () => {
    const token = createRenderToken(DECK, "user_a", { env, now: NOW });
    const [, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ deckId: DECK, userId: "user_b", exp: NOW / 1000 + 600 })).toString("base64url");
    expect(verifyRenderToken(`${forged}.${sig}`, { env, now: NOW })).toBeNull();
  });

  it("rejects a token signed with a different secret", () => {
    const token = createRenderToken(DECK, "user_a", { env: { RENDER_SECRET: "b".repeat(40) }, now: NOW });
    expect(verifyRenderToken(token, { env, now: NOW })).toBeNull();
  });

  it("rejects malformed input without throwing", () => {
    for (const bad of [undefined, "", "abc", "a.b.c", "x.y", `${"!".repeat(10)}.${"?".repeat(10)}`]) {
      expect(verifyRenderToken(bad, { env, now: NOW })).toBeNull();
    }
  });

  it("refuses to sign without a strong secret, and verifies nothing", () => {
    expect(() => createRenderToken(DECK, "user_a", { env: {} })).toThrow(/RENDER_SECRET/);
    expect(() => createRenderToken(DECK, "user_a", { env: { RENDER_SECRET: "short" } })).toThrow(/32 characters/);
    const token = createRenderToken(DECK, "user_a", { env, now: NOW });
    expect(verifyRenderToken(token, { env: {}, now: NOW })).toBeNull();
  });

  it("only signs real deck ids", () => {
    expect(() => createRenderToken("not-a-uuid", "user_a", { env })).toThrow();
  });
});
