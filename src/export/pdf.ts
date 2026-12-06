import { chromium, type Browser } from "playwright";
import { CANVAS } from "@/slides/tokens";
import { createRenderToken } from "@/lib/renderToken";

/**
 * PDF export (PLAN.md §8): Chromium prints the app's own print page, so the
 * PDF uses the editor's renderer. Text stays vector and selectable; the slide
 * fonts are embedded. Runs on the worker (not Vercel).
 */

export interface PdfOptions {
  /** Reuse a browser across exports; otherwise one is launched and closed. */
  browser?: Browser;
  timeoutMs?: number;
}

/** Print any print-page URL (/print/...) to a PDF with one 1920×1080 page per slide. */
export async function printUrlToPdf(url: string, opts: PdfOptions = {}): Promise<{ pdf: Buffer; pages: number }> {
  const browser = opts.browser ?? (await chromium.launch());
  const timeout = opts.timeoutMs ?? 60_000;
  try {
    const page = await browser.newPage({ viewport: { width: CANVAS.width, height: CANVAS.height } });
    try {
      const res = await page.goto(url, { waitUntil: "load", timeout });
      if (!res?.ok()) throw new Error(`Print page returned ${res?.status() ?? "no response"}`);
      // One of two markers renders once the deck has streamed in.
      await page.locator("[data-print-ready], [data-print-error]").first().waitFor({ state: "attached", timeout });
      if ((await page.locator("[data-print-error]").count()) > 0) {
        throw new Error("Deck is not available for printing (bad or expired link, or not ready)");
      }
      const pages = Number(await page.locator("[data-print-ready]").getAttribute("data-print-ready"));
      await page.evaluate(() => document.fonts.ready);
      // The dev server's floating badge would print on page 1.
      await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((el) => el.remove()));
      const pdf = await page.pdf({
        width: `${CANVAS.width}px`,
        height: `${CANVAS.height}px`,
        printBackground: true,
        margin: { top: "0", right: "0", bottom: "0", left: "0" },
        preferCSSPageSize: true,
      });
      return { pdf, pages };
    } finally {
      await page.close();
    }
  } finally {
    if (!opts.browser) await browser.close();
  }
}

/** Export a user's deck: signs a short-lived link to its print page and prints it. */
export async function exportDeckToPdf(
  deck: { deckId: string; userId: string },
  baseUrl: string,
  opts: PdfOptions = {},
): Promise<{ pdf: Buffer; pages: number }> {
  const token = createRenderToken(deck.deckId, deck.userId);
  const url = `${baseUrl.replace(/\/$/, "")}/print/${deck.deckId}?token=${encodeURIComponent(token)}`;
  return printUrlToPdf(url, opts);
}

/**
 * Screenshots of every slide of a user's deck (for the vision quality
 * check), from the same print page as the PDF. Half size (960×540) is plenty
 * to judge layout and keeps the images small.
 */
export async function screenshotDeck(
  deck: { deckId: string; userId: string },
  baseUrl: string,
  opts: PdfOptions & { scale?: number } = {},
): Promise<Buffer[]> {
  const token = createRenderToken(deck.deckId, deck.userId);
  const url = `${baseUrl.replace(/\/$/, "")}/print/${deck.deckId}?token=${encodeURIComponent(token)}`;
  const browser = opts.browser ?? (await chromium.launch());
  const timeout = opts.timeoutMs ?? 60_000;
  try {
    const context = await browser.newContext({ viewport: { width: CANVAS.width, height: CANVAS.height }, deviceScaleFactor: opts.scale ?? 0.5 });
    try {
      const page = await context.newPage();
      const res = await page.goto(url, { waitUntil: "load", timeout });
      if (!res?.ok()) throw new Error(`Print page returned ${res?.status() ?? "no response"}`);
      await page.locator("[data-print-ready], [data-print-error]").first().waitFor({ state: "attached", timeout });
      if ((await page.locator("[data-print-error]").count()) > 0) throw new Error("Deck is not available for rendering");
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((el) => el.remove()));
      const slides = page.locator("[data-slide-id]");
      const shots: Buffer[] = [];
      for (let i = 0; i < (await slides.count()); i++) shots.push(await slides.nth(i).screenshot({ timeout }));
      return shots;
    } finally {
      await context.close();
    }
  } finally {
    if (!opts.browser) await browser.close();
  }
}
