"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exportJobDeps } from "@/jobs/exportDeps";
import { EXPORT_FORMATS, runExportJob } from "@/jobs/exportJob";
import { enqueueExport, workerEnabled } from "@/jobs/queue";
import { deleteOwnedDeck } from "@/lib/decks";
import { proposeOwnedEdit, type ProposeResult } from "@/lib/aiEdit";
import { setOwnedDeckBrandKit } from "@/lib/brandKits";
import { refresh } from "next/cache";
import { saveOwnedSlides, type SaveResult } from "@/lib/deckEdit";
import { checkOwnedDeckQuality, type QualityCheckResult } from "@/lib/quality";
import { ExportError, requestExport } from "@/lib/exports";
import { getOwnedVersionSlides, listOwnedVersions, type VersionSummary } from "@/lib/versions";
import type { Slide } from "@/slides/schema";

/** Delete from the deck page itself, then go back to the dashboard. */
export async function deleteDeckAndLeave(formData: FormData) {
  await deleteOwnedDeck(String(formData.get("id") ?? ""));
  redirect("/dashboard");
}

const SnapshotSchema = z.enum(["ai_edit", "restore"]).optional();

/** Save the editor's slides (validated, ownership- and version-checked in saveOwnedSlides). */
export async function saveSlides(input: { deckId: string; slides: unknown; version: string; snapshot?: string }): Promise<SaveResult> {
  const snapshot = SnapshotSchema.safeParse(input.snapshot);
  return saveOwnedSlides(String(input.deckId), input.slides, String(input.version), { snapshot: snapshot.success ? snapshot.data : undefined });
}

/** Scoped AI edit: returns proposed changes for the editor to show as a diff (nothing is saved). */
export async function proposeEdit(input: { deckId: string; scope: unknown; instruction: unknown }): Promise<ProposeResult> {
  return proposeOwnedEdit(String(input.deckId), input.scope, input.instruction);
}

/** The deck's saved versions, newest first. */
export async function listVersions(deckId: string): Promise<VersionSummary[]> {
  return listOwnedVersions(String(deckId));
}

/** One version's slides, to preview or restore. */
export async function getVersion(deckId: string, versionId: string): Promise<Slide[] | null> {
  return getOwnedVersionSlides(String(deckId), String(versionId));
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

/** Apply one of the user's brand kits to a deck (null: none). */
export async function setDeckBrand(input: { deckId: string; kitId: string | null }): Promise<{ ok: true } | { ok: false; error: string }> {
  const r = await setOwnedDeckBrandKit(String(input.deckId), input.kitId === null ? null : String(input.kitId));
  if ("error" in r) return { ok: false, error: r.error };
  refresh();
  return { ok: true };
}

/** Quality check of the saved deck; with fix, also returns repaired slides for the editor to apply. */
export async function checkQuality(input: { deckId: string; ai: boolean; fix: boolean }): Promise<QualityCheckResult> {
  return checkOwnedDeckQuality(String(input.deckId), { ai: input.ai === true, fix: input.fix === true });
}
