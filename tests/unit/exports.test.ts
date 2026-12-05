import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { CONTENT_TYPES, exportKey, runExportJob, type ExportJobDeps } from "@/jobs/exportJob";
import { assertSafeKey, contentDisposition, getStorage } from "@/lib/storage";
import { SAMPLE_DECKS } from "@/slides/samples";

vi.mock("@/db", () => ({ getDb: () => ({}) }));
vi.mock("@clerk/nextjs/server", () => ({ auth: Object.assign(vi.fn(), { protect: vi.fn() }), currentUser: vi.fn() }));
const { downloadFilename } = await import("@/lib/exports");

const job = {
  exportId: "33333333-3333-4333-8333-333333333333",
  userId: "user_a",
  deckId: "11111111-1111-4111-8111-111111111111",
  format: "pptx" as const,
};
const deck = SAMPLE_DECKS[0].deck;

function deps(over: Partial<ExportJobDeps> = {}) {
  const updates: unknown[] = [];
  const puts: { key: string; size: number; type: string }[] = [];
  const d: ExportJobDeps = {
    loadDeck: async () => deck,
    buildPptx: async () => Buffer.from("pptx-bytes"),
    buildPdf: async () => Buffer.from("pdf-bytes!!"),
    put: async (key, body, type) => void puts.push({ key, size: body.length, type }),
    update: async (_u, _id, patch) => void updates.push(patch),
    ...over,
  };
  return { d, updates, puts };
}

describe("runExportJob", () => {
  it("builds, stores under the owner's folder and records size", async () => {
    const { d, updates, puts } = deps();
    await runExportJob(job, d);
    expect(puts).toEqual([{ key: `exports/user_a/${job.deckId}/${job.exportId}.pptx`, size: 10, type: CONTENT_TYPES.pptx }]);
    expect(updates).toEqual([{ status: "running" }, { status: "done", storageKey: puts[0].key, sizeBytes: 10 }]);
  });

  it("routes PDF to the PDF builder with the owner's id", async () => {
    const buildPdf = vi.fn(async () => Buffer.from("pdf"));
    const { d, puts } = deps({ buildPdf });
    await runExportJob({ ...job, format: "pdf" }, d);
    expect(buildPdf).toHaveBeenCalledWith({ deckId: job.deckId, userId: "user_a" });
    expect(puts[0].type).toBe("application/pdf");
  });

  it("records a user-safe failure instead of leaking errors", async () => {
    const { d, updates, puts } = deps({ buildPptx: async () => Promise.reject(new Error("internal detail")) });
    await runExportJob(job, d);
    expect(puts).toEqual([]);
    expect(updates.at(-1)).toEqual({ status: "failed", error: "The export failed. Please try again." });
  });

  it("fails cleanly when the deck is gone or not ready", async () => {
    const { d, updates } = deps({ loadDeck: async () => null });
    await runExportJob(job, d);
    expect(updates.at(-1)).toMatchObject({ status: "failed", error: expect.stringContaining("isn't ready") });
  });

  it("rejects malformed jobs", async () => {
    await expect(runExportJob({ ...job, format: "docx" }, deps().d)).rejects.toThrow();
  });

  it("builds keys only from validated ids", () => {
    expect(assertSafeKey(exportKey(job))).toBe(exportKey(job));
  });
});

describe("storage", () => {
  it("rejects keys that could escape their folder", () => {
    for (const bad of ["../x", "a/../b", "/etc/passwd", "a//b", "a b", ""]) expect(() => assertSafeKey(bad)).toThrow();
  });

  it("builds a safe attachment header for any title", () => {
    expect(contentDisposition("Q3 review.pptx")).toBe(`attachment; filename="Q3 review.pptx"; filename*=UTF-8''Q3%20review.pptx`);
    const h = contentDisposition('Café "plan" — 2027.pdf');
    expect(h).toContain('filename="Caf_ _plan_ _ 2027.pdf"');
    expect(h).toContain("filename*=UTF-8''Caf%C3%A9%20%22plan%22%20%E2%80%94%202027.pdf");
  });

  it("refuses to run in production without R2", () => {
    expect(() => getStorage({ NODE_ENV: "production" })).toThrow(/R2_ACCOUNT_ID/);
  });

  it("uses R2 when it's configured", () => {
    const s = getStorage({ R2_ACCOUNT_ID: "acc", R2_ACCESS_KEY_ID: "id", R2_SECRET_ACCESS_KEY: "secret", R2_BUCKET: "b" });
    expect(s.kind).toBe("r2");
  });

  const dirs: string[] = [];
  afterAll(async () => Promise.all(dirs.map((d) => rm(d, { recursive: true, force: true }))));

  it("local dev storage round-trips and deletes files", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "iloveppt-storage-"));
    dirs.push(dir);
    const cwd = vi.spyOn(process, "cwd").mockReturnValue(dir);
    const s = getStorage({ NODE_ENV: "development" });
    cwd.mockRestore();
    expect(s.kind).toBe("local");
    await s.put("exports/u/d/e.pdf", Buffer.from("hello"), "application/pdf");
    expect((await s.get("exports/u/d/e.pdf")).toString()).toBe("hello");
    expect(await s.downloadUrl("exports/u/d/e.pdf", "x.pdf")).toBeNull();
    await s.delete("exports/u/d/e.pdf");
    await expect(s.get("exports/u/d/e.pdf")).rejects.toThrow();
  });
});

describe("downloadFilename", () => {
  it("keeps titles readable and safe on every OS", () => {
    expect(downloadFilename("Kestrel — seed pitch", "pptx")).toBe("Kestrel — seed pitch.pptx");
    expect(downloadFilename('Q3: "board" / review?', "pdf")).toBe("Q3- -board- - review-.pdf");
    expect(downloadFilename("   ", "pdf")).toBe("deck.pdf");
    expect(downloadFilename("x".repeat(300), "pdf")).toHaveLength(104);
  });
});
