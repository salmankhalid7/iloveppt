import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

const protect = vi.fn();
vi.mock("@clerk/nextjs/server", () => ({
  auth: Object.assign(vi.fn(), { protect }),
  currentUser: vi.fn(async () => ({ primaryEmailAddress: { emailAddress: "a@example.com" } })),
}));

const inserted: Record<string, unknown>[] = [];
const whereClauses: unknown[] = [];
vi.mock("@/db", () => ({
  getDb: () => ({
    insert: () => ({
      values: (v: Record<string, unknown>) => {
        inserted.push(v);
        return {
          onConflictDoNothing: async () => undefined,
          returning: async () => [{ id: "33333333-3333-4333-8333-333333333333" }],
        };
      },
    }),
    select: () => ({
      from: () => ({
        where: (c: unknown) => {
          whereClauses.push(c);
          return { limit: async () => [], orderBy: async () => [] };
        },
      }),
    }),
    delete: () => ({
      where: (c: unknown) => {
        whereClauses.push(c);
        return { returning: async () => [] };
      },
    }),
  }),
}));

const { cleanFilename, createSourceDoc, deleteOwnedSourceDoc, getOwnedSourceDoc, listOwnedSourceDocs } = await import(
  "@/lib/sources"
);

const ID = "11111111-1111-4111-8111-111111111111";
const compile = (c: unknown) => new PgDialect().sqlToQuery(c as SQL);

beforeEach(() => {
  protect.mockReset();
  protect.mockResolvedValue({ userId: "user_a" });
  inserted.length = 0;
  whereClauses.length = 0;
});

describe("cleanFilename", () => {
  it("strips directories and control characters", () => {
    expect(cleanFilename("C:\\Users\\me\\Q3 memo.pdf")).toBe("Q3 memo.pdf");
    expect(cleanFilename("../../etc/passwd")).toBe("passwd");
    expect(cleanFilename("bad\u0000name\n.docx")).toBe("badname.docx");
  });

  it("bounds length and never returns an empty name", () => {
    expect(cleanFilename("a".repeat(500))).toHaveLength(200);
    expect(cleanFilename("   ")).toBe("Untitled document");
  });
});

describe("source doc helpers", () => {
  it("saves under the signed-in user with a clean name", async () => {
    await createSourceDoc("/tmp/x/memo.pdf", { kind: "pdf", text: "hello", wordCount: 1 });
    const row = inserted.find((v) => "text" in v)!;
    expect(row).toMatchObject({ userId: "user_a", filename: "memo.pdf", kind: "pdf", wordCount: 1 });
  });

  it("names pasted text 'Pasted text'", async () => {
    await createSourceDoc("ignored", { kind: "paste", text: "hello", wordCount: 1 });
    expect(inserted.find((v) => "text" in v)).toMatchObject({ filename: "Pasted text" });
  });

  it("filters every read and delete by the signed-in user", async () => {
    await listOwnedSourceDocs();
    await getOwnedSourceDoc(ID);
    await deleteOwnedSourceDoc(ID);
    expect(whereClauses).toHaveLength(3);
    for (const c of whereClauses) expect(compile(c).params).toContain("user_a");
  });

  it("ignores non-uuid ids without querying", async () => {
    expect(await getOwnedSourceDoc("1 OR 1=1")).toBeNull();
    expect(await deleteOwnedSourceDoc("x")).toBe(false);
    expect(whereClauses).toHaveLength(0);
  });

  it("requires sign-in for everything", async () => {
    protect.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(listOwnedSourceDocs()).rejects.toThrow("NEXT_REDIRECT");
    await expect(createSourceDoc("a.pdf", { kind: "pdf", text: "x", wordCount: 1 })).rejects.toThrow("NEXT_REDIRECT");
    expect(inserted).toHaveLength(0);
  });
});
