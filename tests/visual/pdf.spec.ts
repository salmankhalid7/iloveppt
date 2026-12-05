import { expect, test } from "@playwright/test";
import { printUrlToPdf } from "../../src/export/pdf";
import { SAMPLE_DECKS } from "../../src/slides/samples";

// PDF export against the production build (webServer in playwright.config.ts).

/** Count pages and read the first page size straight from the PDF bytes. */
function inspectPdf(pdf: Buffer) {
  const text = pdf.toString("latin1");
  const pages = (text.match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length;
  const box = text.match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);
  const fonts = [...new Set((text.match(/\/BaseFont\s*\/[A-Z]{6}\+([\w-]+)/g) ?? []).map((m) => m.split("+")[1]))];
  return { pages, width: box ? Number(box[1]) : 0, height: box ? Number(box[2]) : 0, fonts };
}

for (const { slug, deck } of SAMPLE_DECKS) {
  test(`pdf ${slug}: one 16:9 page per slide with fonts embedded`, async ({ browser, baseURL }) => {
    const { pdf, pages } = await printUrlToPdf(`${baseURL}/print/sample/${slug}`, { browser });
    const info = inspectPdf(pdf);
    expect(pages).toBe(deck.slides.length);
    expect(info.pages).toBe(deck.slides.length);
    // 1920×1080 CSS px = 1440×810 pt.
    expect(info.width).toBeCloseTo(1440, 0);
    expect(info.height).toBeCloseTo(810, 0);
    const want = deck.styleFamily === "editorial_dark" ? /PlayfairDisplay/ : /Inter/;
    expect(info.fonts.some((f) => want.test(f)), info.fonts.join(", ")).toBe(true);
    // Vector text, not screenshots: small files.
    expect(pdf.length).toBeLessThan(500_000);
  });
}

test("a user's print page refuses a missing or invalid link", async ({ browser, baseURL }) => {
  const id = "11111111-1111-4111-8111-111111111111";
  for (const q of ["", "?token=not.valid"]) {
    await expect(printUrlToPdf(`${baseURL}/print/${id}${q}`, { browser, timeoutMs: 20_000 })).rejects.toThrow(
      /not available for printing/,
    );
  }
});
