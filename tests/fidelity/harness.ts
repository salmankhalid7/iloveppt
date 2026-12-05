import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { inflateSync } from "node:zlib";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

const run = promisify(execFile);

/**
 * PPTX fidelity harness (PLAN.md §8): render exported .pptx files with
 * LibreOffice, as a user's office app would, and compare each slide with the
 * editor's approved screenshot.
 */

/** The exact font files the editor serves (@fontsource), so LibreOffice uses the same metrics. */
const FONT_FILES = [
  "@fontsource/inter/files/inter-latin-400-normal.woff",
  "@fontsource/inter/files/inter-latin-600-normal.woff",
  "@fontsource/inter/files/inter-latin-700-normal.woff",
  "@fontsource/playfair-display/files/playfair-display-latin-600-normal.woff",
  "@fontsource/playfair-display/files/playfair-display-latin-700-normal.woff",
];

/** WOFF 1.0 → TrueType/OpenType (LibreOffice can't read WOFF). Tables are zlib-compressed. */
export function woffToSfnt(data: Buffer): Buffer {
  if (data.toString("latin1", 0, 4) !== "wOFF") throw new Error("Not a WOFF 1.0 file");
  const flavor = data.readUInt32BE(4);
  const numTables = data.readUInt16BE(12);
  const tables: { tag: string; checksum: number; body: Buffer }[] = [];
  for (let i = 0; i < numTables; i++) {
    const e = 44 + i * 20;
    const tag = data.toString("latin1", e, e + 4);
    const offset = data.readUInt32BE(e + 4);
    const compLength = data.readUInt32BE(e + 8);
    const origLength = data.readUInt32BE(e + 12);
    const checksum = data.readUInt32BE(e + 16);
    const raw = data.subarray(offset, offset + compLength);
    tables.push({ tag, checksum, body: compLength < origLength ? inflateSync(raw) : Buffer.from(raw) });
  }
  tables.sort((a, b) => (a.tag < b.tag ? -1 : 1));
  const entrySelector = Math.floor(Math.log2(numTables));
  const searchRange = 2 ** entrySelector * 16;
  const header = Buffer.alloc(12 + 16 * numTables);
  header.writeUInt32BE(flavor, 0);
  header.writeUInt16BE(numTables, 4);
  header.writeUInt16BE(searchRange, 6);
  header.writeUInt16BE(entrySelector, 8);
  header.writeUInt16BE(numTables * 16 - searchRange, 10);
  let offset = header.length;
  const bodies: Buffer[] = [];
  tables.forEach((t, i) => {
    const r = 12 + i * 16;
    header.write(t.tag, r, "latin1");
    header.writeUInt32BE(t.checksum, r + 4);
    header.writeUInt32BE(offset, r + 8);
    header.writeUInt32BE(t.body.length, r + 12);
    const padded = Buffer.concat([t.body, Buffer.alloc((4 - (t.body.length % 4)) % 4)]);
    bodies.push(padded);
    offset += padded.length;
  });
  return Buffer.concat([header, ...bodies]);
}

/**
 * A fontconfig setup that sees only the project's fonts (plus DejaVu as a
 * last-resort fallback), never a system-installed Inter of another version.
 * Returns the FONTCONFIG_FILE path.
 */
export async function prepareFonts(workDir: string): Promise<string> {
  const dir = path.join(workDir, "fonts");
  await mkdir(dir, { recursive: true });
  for (const f of FONT_FILES) {
    const src = path.join(process.cwd(), "node_modules", f);
    await writeFile(path.join(dir, path.basename(f).replace(/\.woff$/, ".ttf")), woffToSfnt(await readFile(src)));
  }
  const fallback = ["/usr/share/fonts/truetype/dejavu", "/usr/share/fonts/dejavu"].find((d) => existsSync(d));
  const conf = path.join(workDir, "fonts.conf");
  await writeFile(
    conf,
    `<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <dir>${dir}</dir>
  ${fallback ? `<dir>${fallback}</dir>` : ""}
  <cachedir>${path.join(workDir, "fc-cache")}</cachedir>
</fontconfig>
`,
  );
  return conf;
}

/** Convert .pptx files to PDF with headless LibreOffice (one process for all files). */
export async function pptxToPdf(files: string[], outDir: string, fontconfigFile: string, workDir: string): Promise<void> {
  await mkdir(outDir, { recursive: true });
  await run(
    "soffice",
    // The profile location must be a properly encoded file URL (paths may contain spaces).
    ["--headless", `-env:UserInstallation=${pathToFileURL(path.join(workDir, "lo-profile")).href}`, "--convert-to", "pdf", "--outdir", outDir, ...files],
    { env: { ...process.env, FONTCONFIG_FILE: fontconfigFile }, timeout: 300_000 },
  );
}

/** Rasterise every PDF page to a 1920×1080 PNG: <prefix>-01.png, <prefix>-02.png, … */
export async function pdfToPngs(pdf: string, prefix: string): Promise<string[]> {
  await run("pdftoppm", ["-png", "-scale-to-x", "1920", "-scale-to-y", "1080", pdf, prefix], { timeout: 120_000 });
  const dir = path.dirname(prefix);
  const base = path.basename(prefix);
  return (await readdir(dir))
    .filter((f) => f.startsWith(`${base}-`) && f.endsWith(".png"))
    .sort()
    .map((f) => path.join(dir, f));
}

export interface DiffResult {
  ratio: number;
  diffPixels: number;
}

/**
 * Share of pixels that differ visibly between two same-size images. Small
 * anti-aliasing differences between renderers are ignored (pixelmatch
 * threshold + AA detection); layout shifts, missing text and wrong colours
 * are not. Optionally writes a diff image.
 */
export async function compareImages(actualPath: string, expectedPath: string, diffPath?: string): Promise<DiffResult> {
  const a = PNG.sync.read(await readFile(actualPath));
  const e = PNG.sync.read(await readFile(expectedPath));
  if (a.width !== e.width || a.height !== e.height) {
    throw new Error(`Size mismatch ${a.width}×${a.height} vs ${e.width}×${e.height}: ${actualPath}`);
  }
  const diff = diffPath ? new PNG({ width: a.width, height: a.height }) : null;
  const diffPixels = pixelmatch(a.data, e.data, diff?.data ?? null, a.width, a.height, { threshold: 0.2, includeAA: false });
  if (diff && diffPath) await writeFile(diffPath, PNG.sync.write(diff));
  return { diffPixels, ratio: diffPixels / (a.width * a.height) };
}

/** Is a command available? (LibreOffice / poppler may be missing on dev machines.) */
export async function hasCommand(cmd: string): Promise<boolean> {
  try {
    await run("which", [cmd]);
    return true;
  } catch {
    return false;
  }
}
