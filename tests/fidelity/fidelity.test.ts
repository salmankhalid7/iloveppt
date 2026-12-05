import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { exportDeckToPptx } from "@/export/pptx/write";
import { SAMPLE_SLIDES } from "@/slides/fixtures";
import { SAMPLE_DECKS } from "@/slides/samples";
import { StyleFamilySchema, type DeckContent } from "@/slides/schema";
import { compareImages, hasCommand, pdfToPngs, pptxToPdf, prepareFonts, type DiffResult } from "./harness";

/**
 * Export fidelity (PLAN.md §8): every sample-deck and gallery slide, exported
 * to .pptx and rendered by LibreOffice, must look like the editor's approved
 * screenshot (tests/visual/__snapshots__). This test proves the product's main
 * promise, so keep it green.
 *
 *   npm run test:fidelity              # needs soffice (LibreOffice) and pdftoppm (poppler)
 *   FIDELITY_REPORT=1 npm run test:fidelity   # print every slide's score
 */

/** Max share of visibly different pixels per slide. Worst today: 2.07% (Playfair big stats: PowerPoint can't use lining numerals). */
export const MAX_DIFF_RATIO = 0.025;
/** Above this, a diff image is written to test-results/fidelity for inspection. */
const WRITE_DIFF_ABOVE = 0.01;

const WORK = path.join(process.cwd(), "test-results", "fidelity");
const SNAPSHOTS = path.join(process.cwd(), "tests", "visual", "__snapshots__");

/** Playwright's snapshot file naming (non-alphanumerics become "-"). */
const snapshotName = (name: string) => `${name.replace(/[^a-zA-Z0-9.-]/g, "-")}.png`;

interface Case {
  file: string;
  deck: DeckContent;
  /** Target names in the same order as the slides (matches src/app/render/targets.ts). */
  names: string[];
}

const pad = (i: number) => String(i + 1).padStart(2, "0");
const CASES: Case[] = [
  ...SAMPLE_DECKS.map(({ slug, deck }) => ({
    file: `deck-${slug}`,
    deck,
    names: deck.slides.map((s, i) => `deck-${slug}-${pad(i)}-${s.type}`),
  })),
  ...StyleFamilySchema.options.map((family) => ({
    file: `gallery-${family}`,
    deck: { title: `Gallery ${family}`, styleFamily: family, slides: SAMPLE_SLIDES },
    names: SAMPLE_SLIDES.map((s, i) => `gallery-${family}-${pad(i)}-${s.type}`),
  })),
];

const tools = (await hasCommand("soffice")) && (await hasCommand("pdftoppm"));
const results = new Map<string, DiffResult>();

describe.skipIf(!tools && !process.env.CI)("PPTX fidelity (LibreOffice vs editor)", () => {
  beforeAll(async () => {
    if (!tools) throw new Error("LibreOffice (soffice) and poppler (pdftoppm) are required in CI");
    await rm(WORK, { recursive: true, force: true });
    const pptxDir = path.join(WORK, "pptx");
    const pdfDir = path.join(WORK, "pdf");
    const pngDir = path.join(WORK, "png");
    await mkdir(pptxDir, { recursive: true });
    await mkdir(pngDir, { recursive: true });

    const fonts = await prepareFonts(WORK);
    const files = await Promise.all(
      CASES.map(async (c) => {
        const file = path.join(pptxDir, `${c.file}.pptx`);
        await writeFile(file, await exportDeckToPptx(c.deck));
        return file;
      }),
    );
    await pptxToPdf(files, pdfDir, fonts, WORK);

    for (const c of CASES) {
      const pages = await pdfToPngs(path.join(pdfDir, `${c.file}.pdf`), path.join(pngDir, c.file));
      expect(pages, `${c.file}: one rendered page per slide`).toHaveLength(c.deck.slides.length);
      for (let i = 0; i < pages.length; i++) {
        const name = c.names[i];
        const first = await compareImages(pages[i], path.join(SNAPSHOTS, snapshotName(name)));
        const r =
          first.ratio > WRITE_DIFF_ABOVE
            ? await compareImages(pages[i], path.join(SNAPSHOTS, snapshotName(name)), path.join(WORK, `${name}.diff.png`))
            : first;
        results.set(name, r);
      }
    }

    if (process.env.FIDELITY_REPORT) {
      const rows = [...results].sort((a, b) => b[1].ratio - a[1].ratio);
      console.log(rows.map(([n, r]) => `${(r.ratio * 100).toFixed(2).padStart(6)}%  ${n}`).join("\n"));
    }
  }, 600_000);

  for (const c of CASES) {
    for (const name of c.names) {
      it(`${name} matches the editor`, () => {
        const r = results.get(name);
        expect(r, "rendered").toBeDefined();
        expect(r!.ratio, `${(r!.ratio * 100).toFixed(2)}% of pixels differ; see test-results/fidelity/${name}.diff.png`).toBeLessThanOrEqual(
          MAX_DIFF_RATIO,
        );
      });
    }
  }
});
