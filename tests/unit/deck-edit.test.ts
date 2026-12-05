import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { SlideSchema } from "@/slides/schema";

const DECK = "11111111-1111-4111-8111-111111111111";
const VERSION = "2026-12-05T10:00:00.123Z";
const slide = (id: string) => SlideSchema.parse({ id, type: "statement", title: `Point ${id}` });

let owned: Record<string, unknown> | null;
vi.mock("@/lib/auth", () => ({ getOwnedDeck: async () => owned }));
const versionCalls: string[] = [];
vi.mock("@/lib/versionStore", () => ({
  insertVersion: async (_u: string, _d: string, slides: { id: string }[], reason: string) => {
    versionCalls.push(`${reason}:${slides.map((s) => s.id).join(",")}`);
  },
  checkpointIfDue: async (_u: string, _d: string, slides: { id: string }[]) => {
    versionCalls.push(`checkpoint:${slides.map((s) => s.id).join(",")}`);
    return true;
  },
}));
let sourceText: string | null = null;
vi.mock("@/lib/sources", () => ({ getOwnedSourceDoc: async () => (sourceText === null ? null : { text: sourceText }) }));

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
  versionCalls.length = 0;
  sourceText = null;
  returning = [{ updatedAt: new Date("2026-12-05T10:01:00.000Z") }];
  owned = {
    id: DECK,
    userId: "user_a",
    status: "ready",
    styleFamily: "consulting",
    sourceDocId: null,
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
    expect(r).toEqual({ ok: true, updatedAt: "2026-12-05T10:01:00.000Z", review: { overflow: {}, checks: null } });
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

  it("clears 'couldn't write' once the user edits that slide, and redoes the fit check", async () => {
    const long = SlideSchema.parse({
      id: "s2",
      type: "statement",
      title: "Our enterprise customers renewed at record rates across every single region this year",
    });
    const r = await saveOwnedSlides(DECK, [slide("s1"), long, { ...slide("s3"), title: "Edited" }], VERSION);
    const report = (updates[0].set.generation as { report: { fallbacks: number[]; overflowing: { index: number; paths: string[] }[] } }).report;
    expect(report.fallbacks).toEqual([]);
    expect(report.overflowing).toEqual([{ index: 1, paths: ["title"] }]);
    expect(r.ok && r.review.overflow.s2).toEqual([expect.objectContaining({ path: "title", maxLines: 3 })]);
  });

  it("checks numbers against the source document when the deck has one", async () => {
    owned = { ...owned!, sourceDocId: "22222222-2222-4222-8222-222222222222" };
    sourceText = "Revenue grew 40% last year. Churn fell.";
    const withNumber = SlideSchema.parse({ id: "s1", type: "statement", title: "Revenue grew 45%", sourceRefs: [0] });
    const r = await saveOwnedSlides(DECK, [withNumber], VERSION);
    expect(r.ok && r.review.checks?.s1.unverified.map((n) => n.display)).toEqual(["45%"]);
  });

  it("keeps the previous state: a checkpoint normally, always before a restore or AI edit, never on a conflict", async () => {
    await saveOwnedSlides(DECK, [slide("s3")], VERSION);
    await saveOwnedSlides(DECK, [slide("s1")], VERSION, { snapshot: "restore" });
    await saveOwnedSlides(DECK, [slide("s2")], VERSION, { snapshot: "ai_edit" });
    returning = [];
    await saveOwnedSlides(DECK, [slide("s2")], VERSION, { snapshot: "ai_edit" });
    expect(versionCalls).toEqual(["checkpoint:s1,s2,s3", "restore:s1,s2,s3", "ai_edit:s1,s2,s3"]);
  });
});
