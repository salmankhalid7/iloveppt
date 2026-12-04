import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

const protect = vi.fn();
vi.mock("@clerk/nextjs/server", () => ({
  auth: Object.assign(vi.fn(), { protect }),
  currentUser: vi.fn(),
}));

// Record the WHERE clause the query is built with, and return a fake row.
const where = vi.fn();
const fakeRow: Record<string, unknown> = {
  id: "11111111-1111-4111-8111-111111111111",
  userId: "user_a",
  slides: [],
};
vi.mock("@/db", () => ({
  getDb: () => ({
    select: () => ({
      from: () => ({
        where: (clause: unknown) => {
          where(clause);
          return { limit: async () => [fakeRow] };
        },
      }),
    }),
  }),
}));

const { getOwnedDeck, requireUserId } = await import("@/lib/auth");

describe("auth helpers", () => {
  beforeEach(() => {
    protect.mockReset();
    where.mockReset();
  });

  it("requireUserId returns the Clerk user id", async () => {
    protect.mockResolvedValue({ userId: "user_a" });
    await expect(requireUserId()).resolves.toBe("user_a");
  });

  it("requireUserId propagates Clerk's redirect when signed out", async () => {
    protect.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(requireUserId()).rejects.toThrow("NEXT_REDIRECT");
  });

  it("getOwnedDeck returns null for a non-uuid id without querying", async () => {
    protect.mockResolvedValue({ userId: "user_a" });
    await expect(getOwnedDeck("not-a-uuid")).resolves.toBeNull();
    expect(where).not.toHaveBeenCalled();
  });

  it("getOwnedDeck checks auth before touching the database", async () => {
    protect.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(getOwnedDeck(fakeRow.id as string)).rejects.toThrow("NEXT_REDIRECT");
    expect(where).not.toHaveBeenCalled();
  });

  it("getOwnedDeck filters by the signed-in user's id", async () => {
    protect.mockResolvedValue({ userId: "user_a" });
    // A missing or retired style family falls back to the default.
    await expect(getOwnedDeck(fakeRow.id as string)).resolves.toEqual({ ...fakeRow, styleFamily: "consulting" });
    expect(where).toHaveBeenCalledOnce();
    // Compile the WHERE clause: it must filter on both deck id and user id.
    const { sql, params } = new PgDialect().sqlToQuery(where.mock.calls[0][0] as SQL);
    expect(sql).toContain('"user_id"');
    expect(params).toEqual([fakeRow.id, "user_a"]);
  });

  it("getOwnedDeck rejects stored slides that break the schema", async () => {
    protect.mockResolvedValue({ userId: "user_a" });
    fakeRow.slides = [{ id: "s1", type: "not_a_layout" }];
    await expect(getOwnedDeck(fakeRow.id as string)).rejects.toThrow();
    fakeRow.slides = [];
  });
});
