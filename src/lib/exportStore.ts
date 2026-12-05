import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { exportsTable } from "@/db/schema";

/**
 * Export rows without a browser session (worker), always scoped to the
 * owner id stored on the job.
 */
export interface ExportPatch {
  status: "running" | "done" | "failed";
  storageKey?: string;
  sizeBytes?: number;
  error?: string;
}

export async function updateExport(userId: string, exportId: string, patch: ExportPatch): Promise<void> {
  await getDb()
    .update(exportsTable)
    .set({ ...patch, ...(patch.status === "running" ? {} : { finishedAt: new Date() }) })
    .where(and(eq(exportsTable.id, exportId), eq(exportsTable.userId, userId)));
}
