import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { SlideSchema } from "@/slides/schema";

const DECK = "11111111-1111-4111-8111-111111111111";
const VERSION = "2026-12-05T10:00:00.123Z";
const slide = (id: string) => SlideSchema.parse({ id, type: "statement", title: `Point ${id}` });

let owned: Record<string, unknown> | null;
vi.mock("@/lib/auth", () => ({ getOwnedDeck: async () => owned }));

const updates: { set: Record<string, unknown>; where: unknown }[] = [];
let returning: { updatedAt: Date }[] = [];
vi.mock("@/db", () => ({
  getDb: () => ({
    update: () => ({
      set: (set: Record<string, unknown>) => ({
        where: (where: unknown) => {
          updates.push({ set, where });
          return { returning: async () => returning };
        },
      }),
    }),
  }),
}));

const { saveOwnedSlides } = await import("@/lib/deckEdit");

beforeEach(() => {
  updates.length = 0;
  returning = [{ updatedAt: new Date("2026-12-05T10:01:00.000Z") }];
  owned = {
    id: DECK,
    userId: "user_a",
    status: "ready",
    slides: [slide("s1"), slide("s2"), slide("s3")],
    generation: {
      stage: "done",
      done: 3,
      total: 3,
      startedAt: VERSION,
      updatedAt: VERSION,
      report: { fallbacks: [2], overflowing: [], repeats: [], costUsd: 0.1, seconds: 30, promptVersions: {} },
    },
  };
});

describe("saveOwnedSlides", () => {
  it("saves validated slides and returns the new version", async () => {
    const r = await saveOwnedSlides(DECK, [slide("s3"), slide("s1"), slide("s2")], VERSION);
    expect(r).toEqual({ ok: true, updatedAt: "2026-12-05T10:01:00.000Z" });
    expect((updates[0].set.slides as { id: string }[]).map((s) => s.id)).toEqual(["s3", "s1", "s2"]);
  });

  it("checks owner and version in the same statement, at millisecond precision", async () => {
    await saveOwnedSlides(DECK, [slide("s1")], VERSION);
    const { sql, params } = new PgDialect().sqlToQuery(updates[0].where as SQL);
    expect(sql).toContain('"user_id"');
    expect(sql).toContain("date_trunc('milliseconds'");
    expect(params).toEqual(expect.arrayContaining([DECK, "user_a", VERSION]));
  });

  it("reports a conflict when the deck changed since it was loaded", async () => {
    returning = [];
    const r = await saveOwnedSlides(DECK, [slide("s1")], VERSION);
    expect(r).toMatchObject({ ok: false, reason: "conflict" });
  });

  it("keeps the 'needs a look' marker on the same slide after a reorder", async () => {
    await saveOwnedSlides(DECK, [slide("s3"), slide("s1"), slide("s2")], VERSION);
    expect((updates[0].set.generation as { report: { fallbacks: number[] } }).report.fallbacks).toEqual([0]);
  });

  it("rejects invalid slides, empty decks, decks being generated and other users' decks", async () => {
    expect(await saveOwnedSlides(DECK, [{ id: "x", type: "nope" }], VERSION)).toMatchObject({ reason: "invalid" });
    expect(await saveOwnedSlides(DECK, [], VERSION)).toMatchObject({ reason: "invalid" });
    expect(await saveOwnedSlides(DECK, [slide("s1"), slide("s1")], VERSION)).toMatchObject({ reason: "invalid" });
    owned = { ...owned!, status: "generating" };
    expect(await saveOwnedSlides(DECK, [slide("s1")], VERSION)).toMatchObject({ reason: "not_ready" });
    owned = null;
    expect(await saveOwnedSlides(DECK, [slide("s1")], VERSION)).toMatchObject({ reason: "not_found" });
    expect(updates).toHaveLength(0);
  });
});
