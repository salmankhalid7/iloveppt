import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  detectKind,
  extractFromFile,
  extractFromPaste,
  MAX_FILE_BYTES,
  MAX_WORDS,
  normaliseText,
  SourceDocError,
} from "@/lib/extract";

const fixture = (name: string) => new Uint8Array(readFileSync(`tests/fixtures/sources/${name}`));

// Facts that must survive extraction unchanged (numbers feed source grounding).
const FACTS = ["52%", "140 utility companies", "90 days", "$1.3M", "Q4 2026"];

describe("extractFromFile", () => {
  it.each([
    ["memo.pdf", "pdf"],
    ["memo.docx", "docx"],
    ["memo.md", "text"],
  ] as const)("reads %s as %s and keeps every number", async (file, kind) => {
    const out = await extractFromFile(fixture(file));
    expect(out.kind).toBe(kind);
    for (const fact of FACTS) expect(out.text).toContain(fact);
    expect(out.wordCount).toBeGreaterThan(30);
  });

  it("detects type from content, not the file name", () => {
    expect(detectKind(fixture("memo.pdf"))).toBe("pdf");
    expect(detectKind(fixture("memo.docx"))).toBe("docx");
    expect(detectKind(fixture("legacy.doc"))).toBe("legacy-office");
  });

  it("explains a PDF with no text layer (e.g. a scan)", async () => {
    await expect(extractFromFile(fixture("blank.pdf"))).rejects.toThrow(/couldn't find text in this PDF/);
  });

  it("rejects legacy .doc with a way forward", async () => {
    await expect(extractFromFile(fixture("legacy.doc"))).rejects.toThrow(/Save it as \.docx/);
  });

  it("rejects binary files that aren't documents", async () => {
    await expect(extractFromFile(fixture("image.png"))).rejects.toThrow(SourceDocError);
  });

  it("rejects a zip that isn't a Word document", async () => {
    const notDocx = new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...new Array(100).fill(0)]);
    await expect(extractFromFile(notDocx)).rejects.toThrow(/couldn't read this file/);
  });

  it("rejects empty and oversized files before parsing", async () => {
    await expect(extractFromFile(new Uint8Array())).rejects.toThrow(/empty/);
    await expect(extractFromFile(new Uint8Array(MAX_FILE_BYTES + 1))).rejects.toThrow(/up to 4 MB/);
  });
});

describe("extractFromPaste", () => {
  it("accepts pasted text", () => {
    const out = extractFromPaste("word ".repeat(30));
    expect(out).toMatchObject({ kind: "paste", wordCount: 30 });
  });

  it("asks for more than a handful of words", () => {
    expect(() => extractFromPaste("too short")).toThrow(/only 2 words/);
  });

  it("refuses to silently cut a huge document", () => {
    expect(() => extractFromPaste("word ".repeat(MAX_WORDS + 1))).toThrow(/limit is 60,000/);
  });
});

describe("normaliseText", () => {
  it("cleans whitespace without touching words or numbers", () => {
    expect(normaliseText("  A\r\nB   C   \n\n\n\n$1.3M\u0007 ")).toBe("A\nB C\n\n$1.3M");
  });
});
