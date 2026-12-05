import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

const protect = vi.fn();
vi.mock("@clerk/nextjs/server", () => ({
  auth: Object.assign(vi.fn(), { protect }),
  currentUser: vi.fn(async () => ({ primaryEmailAddress: { emailAddress: "a@example.com" } })),
}));

// Fake Drizzle: records inserted values and delete WHERE clauses.
const inserted: Record<string, unknown>[] = [];
const deleteWhere = vi.fn();
let deleteReturns: { id: string }[] = [];
vi.mock("@/db", () => ({
  getDb: () => ({
    insert: () => ({
      values: (v: Record<string, unknown>) => {
        inserted.push(v);
        return {
          onConflictDoNothing: async () => undefined,
          returning: async () => [{ id: "22222222-2222-4222-8222-222222222222" }],
        };
      },
    }),
    delete: () => ({
      where: (clause: unknown) => {
        deleteWhere(clause);
        return { returning: async () => deleteReturns };
      },
    }),
  }),
}));

// Stored export files: record what would be deleted.
const deletedFiles: string[][] = [];
vi.mock("@/lib/exportFiles", () => ({
  exportKeysFor: async (_userId: string, deckId?: string) => (deckId ? [`exports/user_a/${deckId}/x.pptx`] : []),
  deleteStoredFiles: async (keys: string[]) => {
    deletedFiles.push(keys);
    return 0;
  },
}));

const { createDeckFromSample, deleteOwnedDeck } = await import("@/lib/decks");
const { SAMPLE_DECKS } = await import("@/slides/samples");

const DECK_ID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  protect.mockReset();
  protect.mockResolvedValue({ userId: "user_a" });
  inserted.length = 0;
  deleteWhere.mockReset();
  deleteReturns = [];
  deletedFiles.length = 0;
});

describe("createDeckFromSample", () => {
  it("copies a sample into the signed-in user's decks", async () => {
    const id = await createDeckFromSample("pitch");
    expect(id).toBe("22222222-2222-4222-8222-222222222222");
    // First insert is the users row, second is the deck.
    const deck = inserted.find((v) => "slides" in v)!;
    const pitch = SAMPLE_DECKS.find((d) => d.slug === "pitch")!.deck;
    expect(deck).toMatchObject({ userId: "user_a", title: pitch.title, styleFamily: pitch.styleFamily });
    expect(deck.slides).toEqual(pitch.slides);
  });

  it("rejects unknown samples before touching the database", async () => {
    await expect(createDeckFromSample("../../etc")).rejects.toThrow();
    expect(inserted).toHaveLength(0);
  });

  it("requires sign-in", async () => {
    protect.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(createDeckFromSample("pitch")).rejects.toThrow("NEXT_REDIRECT");
    expect(inserted).toHaveLength(0);
  });
});

describe("deleteOwnedDeck", () => {
  it("deletes only where both deck id and user id match", async () => {
    deleteReturns = [{ id: DECK_ID }];
    await expect(deleteOwnedDeck(DECK_ID)).resolves.toBe(true);
    const { sql, params } = new PgDialect().sqlToQuery(deleteWhere.mock.calls[0][0] as SQL);
    expect(sql).toContain('"user_id"');
    expect(params).toEqual([DECK_ID, "user_a"]);
  });

  it("returns false when nothing matched (someone else's deck) and keeps its files", async () => {
    deleteReturns = [];
    await expect(deleteOwnedDeck(DECK_ID)).resolves.toBe(false);
    expect(deletedFiles).toEqual([]);
  });

  it("deletes the deck's exported files too", async () => {
    deleteReturns = [{ id: DECK_ID }];
    await deleteOwnedDeck(DECK_ID);
    expect(deletedFiles).toEqual([[`exports/user_a/${DECK_ID}/x.pptx`]]);
  });

  it("ignores ids that aren't uuids", async () => {
    await expect(deleteOwnedDeck("1 OR 1=1")).resolves.toBe(false);
    expect(deleteWhere).not.toHaveBeenCalled();
  });

  it("requires sign-in", async () => {
    protect.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(deleteOwnedDeck(DECK_ID)).rejects.toThrow("NEXT_REDIRECT");
    expect(deleteWhere).not.toHaveBeenCalled();
  });
});
