import "server-only";
import { and, eq, isNotNull } from "drizzle-orm";
import { getDb } from "@/db";
import { exportsTable } from "@/db/schema";
import { getStorage } from "@/lib/storage";

/**
 * Stored export files are outside the database, so deleting a deck or an
 * account must remove them explicitly (PLAN.md §10: data is really deleted).
 */

/** Storage keys of a user's exports, optionally for one deck. */
export async function exportKeysFor(userId: string, deckId?: string): Promise<string[]> {
  const rows = await getDb()
    .select({ key: exportsTable.storageKey })
    .from(exportsTable)
    .where(
      and(
        eq(exportsTable.userId, userId),
        isNotNull(exportsTable.storageKey),
        ...(deckId ? [eq(exportsTable.deckId, deckId)] : []),
      ),
    );
  return rows.map((r) => r.key!).filter(Boolean);
}

/** Delete files, best effort: one failure doesn't stop the rest. Returns how many failed. */
export async function deleteStoredFiles(keys: string[]): Promise<number> {
  if (keys.length === 0) return 0;
  const storage = getStorage();
  const results = await Promise.allSettled(keys.map((k) => storage.delete(k)));
  const failed = results.filter((r) => r.status === "rejected");
  if (failed.length) console.error(`could not delete ${failed.length} stored file(s)`, failed);
  return failed.length;
}
