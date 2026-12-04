import { countWords } from "@/slides/schema";

/**
 * Turn an uploaded file or pasted text into clean plain text for the AI
 * pipeline. The file type is decided from its first bytes, never from the
 * name or the browser-supplied MIME type.
 */

/** Stay under Vercel's 4.5 MB request body limit (multipart overhead included). */
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const MIN_WORDS = 20;
/** ~240 pages of prose; plenty for a deck and keeps AI cost predictable. */
export const MAX_WORDS = 60_000;

export type SourceKind = "pdf" | "docx" | "text" | "paste";

export interface Extracted {
  kind: SourceKind;
  text: string;
  wordCount: number;
}

/** A problem the user can fix; `message` is safe to show them. */
export class SourceDocError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SourceDocError";
  }
}

const startsWith = (bytes: Uint8Array, sig: number[]) => sig.every((b, i) => bytes[i] === b);
const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
const ZIP = [0x50, 0x4b, 0x03, 0x04]; // PK.. (docx is a zip)
const OLE = [0xd0, 0xcf, 0x11, 0xe0]; // legacy .doc / .ppt / .xls

export function detectKind(bytes: Uint8Array): "pdf" | "docx" | "legacy-office" | "text" {
  if (startsWith(bytes, PDF)) return "pdf";
  if (startsWith(bytes, ZIP)) return "docx";
  if (startsWith(bytes, OLE)) return "legacy-office";
  return "text";
}

/**
 * Normalise whitespace without changing words or numbers: unify line breaks,
 * drop control characters, trim line ends, collapse runs of blank lines.
 */
export function normaliseText(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/ /g, " ")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function finish(kind: SourceKind, raw: string): Extracted {
  const text = normaliseText(raw);
  const wordCount = countWords(text);
  if (wordCount < MIN_WORDS) {
    throw new SourceDocError(
      kind === "pdf"
        ? "We couldn't find text in this PDF. If it's a scan, export it with text (OCR) or paste the text instead."
        : `That's only ${wordCount} words. Add at least ${MIN_WORDS} words so there's something to build slides from.`,
    );
  }
  if (wordCount > MAX_WORDS) {
    // Never silently cut a document: numbers later in it would go missing.
    throw new SourceDocError(
      `That document has ${wordCount.toLocaleString("en-US")} words; the limit is ${MAX_WORDS.toLocaleString("en-US")}. Upload the section the deck is about.`,
    );
  }
  return { kind, text, wordCount };
}

async function extractPdf(bytes: Uint8Array): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  try {
    const pdf = await getDocumentProxy(bytes);
    const { text } = await extractText(pdf, { mergePages: false });
    return text.join("\n\n");
  } catch {
    throw new SourceDocError("We couldn't read this PDF. It may be damaged or password-protected.");
  }
}

async function extractDocx(bytes: Uint8Array): Promise<string> {
  const mammoth = (await import("mammoth")).default;
  try {
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    return value;
  } catch {
    throw new SourceDocError("We couldn't read this file. Upload a .docx, .pdf or plain text file.");
  }
}

function decodeText(bytes: Uint8Array): string {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new SourceDocError("That file isn't a format we can read. Upload a .docx, .pdf, .txt or .md file.");
  }
  if (text.includes("\u0000")) {
    throw new SourceDocError("That file isn't a format we can read. Upload a .docx, .pdf, .txt or .md file.");
  }
  return text.replace(/^﻿/, "");
}

export async function extractFromFile(bytes: Uint8Array): Promise<Extracted> {
  if (bytes.byteLength === 0) throw new SourceDocError("That file is empty.");
  if (bytes.byteLength > MAX_FILE_BYTES) {
    throw new SourceDocError(`Files can be up to ${MAX_FILE_BYTES / 1024 / 1024} MB. Paste the text instead, or upload a smaller file.`);
  }

  switch (detectKind(bytes)) {
    case "pdf":
      return finish("pdf", await extractPdf(bytes));
    case "docx":
      return finish("docx", await extractDocx(bytes));
    case "legacy-office":
      throw new SourceDocError("Old .doc files aren't supported. Save it as .docx or PDF and upload again.");
    case "text":
      return finish("text", decodeText(bytes));
  }
}

export function extractFromPaste(text: string): Extracted {
  return finish("paste", text);
}
