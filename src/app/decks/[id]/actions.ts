"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exportJobDeps } from "@/jobs/exportDeps";
import { EXPORT_FORMATS, runExportJob } from "@/jobs/exportJob";
import { enqueueExport, workerEnabled } from "@/jobs/queue";
import { deleteOwnedDeck } from "@/lib/decks";
import { saveOwnedSlides, type SaveResult } from "@/lib/deckEdit";
import { ExportError, requestExport } from "@/lib/exports";

/** Delete from the deck page itself, then go back to the dashboard. */
export async function deleteDeckAndLeave(formData: FormData) {
  await deleteOwnedDeck(String(formData.get("id") ?? ""));
  redirect("/dashboard");
}

/** Save the editor's slides (validated, ownership- and version-checked in saveOwnedSlides). */
export async function saveSlides(input: { deckId: string; slides: unknown; version: string }): Promise<SaveResult> {
  return saveOwnedSlides(String(input.deckId), input.slides, String(input.version));
}

const StartExportSchema = z.object({ deckId: z.uuid(), format: z.enum(EXPORT_FORMATS) });

export type StartExportResult = { exportId: string } | { error: string };

/**
 * Queue a PPTX or PDF export of one of the user's decks. Runs on the worker
 * when WORKER_ENABLED=1, otherwise right after this response (local dev).
 */
export async function startExport(input: { deckId: string; format: string }): Promise<StartExportResult> {
  const parsed = StartExportSchema.safeParse(input);
  if (!parsed.success) return { error: "Unknown export format." };
  const { deckId, format } = parsed.data;

  if (format === "pdf" && !workerEnabled() && process.env.NODE_ENV === "production") {
    return { error: "PDF export isn't available yet on this server." };
  }

  let created;
  try {
    created = await requestExport(deckId, format);
  } catch (err) {
    if (err instanceof ExportError) return { error: err.message };
    throw err;
  }
  const job = { exportId: created.exportId, userId: created.userId, deckId, format };

  if (workerEnabled()) {
    try {
      await enqueueExport(job);
    } catch (err) {
      console.error("enqueue export failed", err);
      await exportJobDeps().update(created.userId, created.exportId, { status: "failed", error: "Couldn't start the export. Please try again." });
      return { error: "Couldn't start the export. Please try again." };
    }
  } else {
    after(() => runExportJob(job, exportJobDeps()));
  }
  return { exportId: created.exportId };
}
