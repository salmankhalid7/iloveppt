import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { sourceDocs, type SourceDoc } from "@/db/schema";
import { deckIdSchema as uuidSchema, ensureUserRow, requireUserId } from "@/lib/auth";
import type { Extracted } from "@/lib/extract";

/** Keep only a safe display name: no directories, no control characters, bounded length. */
export function cleanFilename(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 200);
  return cleaned || "Untitled document";
}

/** Save extracted text as one of the signed-in user's source documents. */
export async function createSourceDoc(filename: string, extracted: Extracted): Promise<string> {
  const userId = await ensureUserRow();
  const [row] = await getDb()
    .insert(sourceDocs)
    .values({
      userId,
      filename: extracted.kind === "paste" ? "Pasted text" : cleanFilename(filename),
      kind: extracted.kind,
      text: extracted.text,
      wordCount: extracted.wordCount,
    })
    .returning({ id: sourceDocs.id });
  return row.id;
}

export interface SourceDocSummary {
  id: string;
  filename: string;
  kind: string;
  wordCount: number;
  preview: string;
  createdAt: Date;
}

/** The user's documents, newest first, with a short preview instead of the full text. */
export async function listOwnedSourceDocs(): Promise<SourceDocSummary[]> {
  const userId = await requireUserId();
  return getDb()
    .select({
      id: sourceDocs.id,
      filename: sourceDocs.filename,
      kind: sourceDocs.kind,
      wordCount: sourceDocs.wordCount,
      preview: sql<string>`left(${sourceDocs.text}, 280)`,
      createdAt: sourceDocs.createdAt,
    })
    .from(sourceDocs)
    .where(eq(sourceDocs.userId, userId))
    .orderBy(desc(sourceDocs.createdAt));
}

/** The document if the signed-in user owns it, otherwise null. */
export async function getOwnedSourceDoc(id: string): Promise<SourceDoc | null> {
  const userId = await requireUserId();
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) return null;
  const [doc] = await getDb()
    .select()
    .from(sourceDocs)
    .where(and(eq(sourceDocs.id, parsed.data), eq(sourceDocs.userId, userId)))
    .limit(1);
  return doc ?? null;
}

/** Permanently delete a document the signed-in user owns. */
export async function deleteOwnedSourceDoc(id: string): Promise<boolean> {
  const userId = await requireUserId();
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) return false;
  const deleted = await getDb()
    .delete(sourceDocs)
    .where(and(eq(sourceDocs.id, parsed.data), eq(sourceDocs.userId, userId)))
    .returning({ id: sourceDocs.id });
  return deleted.length > 0;
}
