import { z } from "zod";
import type { RenderDeck } from "@/lib/renderDeck";

export const EXPORT_FORMATS = ["pptx", "pdf"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export const ExportJobSchema = z.object({
  exportId: z.uuid(),
  userId: z.string().min(1),
  deckId: z.uuid(),
  format: z.enum(EXPORT_FORMATS),
});
export type ExportJob = z.infer<typeof ExportJobSchema>;

export const CONTENT_TYPES: Record<ExportFormat, string> = {
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  pdf: "application/pdf",
};

/** Where an export's file lives: one folder per user and deck. */
export function exportKey(job: Pick<ExportJob, "userId" | "deckId" | "exportId" | "format">): string {
  return `exports/${job.userId}/${job.deckId}/${job.exportId}.${job.format}`;
}

export interface ExportJobDeps {
  loadDeck(userId: string, deckId: string): Promise<RenderDeck | null>;
  buildPptx(deck: RenderDeck): Promise<Buffer>;
  buildPdf(job: { deckId: string; userId: string }): Promise<Buffer>;
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  /** Analytics (optional so tests can leave it out). */
  track?(name: "export_done", userId: string, props: { format: string }): Promise<void>;
  update(userId: string, exportId: string, patch: { status: "running" | "done" | "failed"; storageKey?: string; sizeBytes?: number; error?: string }): Promise<void>;
}

/**
 * Build one export and store it. Problems are recorded on the export row for
 * the user to see; only unexpected crashes are re-thrown (so pg-boss retries).
 */
export async function runExportJob(data: unknown, deps: ExportJobDeps): Promise<void> {
  const job = ExportJobSchema.parse(data);
  await deps.update(job.userId, job.exportId, { status: "running" });

  const deck = await deps.loadDeck(job.userId, job.deckId);
  if (!deck) {
    await deps.update(job.userId, job.exportId, { status: "failed", error: "This deck isn't ready to export (or was deleted)." });
    return;
  }

  try {
    const file = job.format === "pptx" ? await deps.buildPptx(deck) : await deps.buildPdf({ deckId: job.deckId, userId: job.userId });
    const key = exportKey(job);
    await deps.put(key, file, CONTENT_TYPES[job.format]);
    await deps.update(job.userId, job.exportId, { status: "done", storageKey: key, sizeBytes: file.length });
    await deps.track?.("export_done", job.userId, { format: job.format });
  } catch (err) {
    console.error(`export ${job.exportId} (${job.format}) failed`, err);
    await deps.update(job.userId, job.exportId, { status: "failed", error: "The export failed. Please try again." });
  }
}
