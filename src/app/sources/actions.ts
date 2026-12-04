"use server";

import { refresh } from "next/cache";
import { extractFromFile, extractFromPaste, SourceDocError } from "@/lib/extract";
import { createSourceDoc, deleteOwnedSourceDoc } from "@/lib/sources";

export interface AddSourceState {
  error?: string;
  added?: { filename: string; wordCount: number };
}

/** Upload a file or paste text; extract it and save it as a source document. */
export async function addSource(_prev: AddSourceState, formData: FormData): Promise<AddSourceState> {
  const file = formData.get("file");
  const pasted = String(formData.get("text") ?? "");

  try {
    let saved: AddSourceState["added"];
    if (file instanceof File && file.size > 0) {
      const extracted = await extractFromFile(new Uint8Array(await file.arrayBuffer()));
      await createSourceDoc(file.name, extracted);
      saved = { filename: file.name, wordCount: extracted.wordCount };
    } else if (pasted.trim()) {
      const extracted = extractFromPaste(pasted);
      await createSourceDoc("", extracted);
      saved = { filename: "Pasted text", wordCount: extracted.wordCount };
    } else {
      return { error: "Choose a file or paste some text." };
    }
    refresh();
    return { added: saved };
  } catch (err) {
    // Only messages written for users are shown; anything else is a real bug.
    if (err instanceof SourceDocError) return { error: err.message };
    throw err;
  }
}

export async function deleteSource(formData: FormData) {
  await deleteOwnedSourceDoc(String(formData.get("id") ?? ""));
  refresh();
}
