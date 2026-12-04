/**
 * Render slides to PNG at 1920×1080 using the real app renderer.
 *
 *   npm run preview:slides                       # all slides, server at :3000
 *   npm run preview:slides -- pitch              # only targets whose name contains "pitch"
 *   npm run preview:slides -- --base http://localhost:3100 --out tmp/png
 *
 * Needs the app running (`npm run dev` or `npm start`). Output goes to
 * previews/ (git-ignored) plus an index.html contact sheet.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";
import { ALL_TARGETS } from "../src/app/render/targets";

function parseArgs(argv: string[]) {
  let base = "http://localhost:3000";
  let out = "previews";
  const filters: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--base") base = argv[++i];
    else if (argv[i] === "--out") out = argv[++i];
    else filters.push(argv[i]);
  }
  return { base: base.replace(/\/$/, ""), out, filters };
}

async function main() {
  const { base, out, filters } = parseArgs(process.argv.slice(2));
  const targets = ALL_TARGETS.filter((t) => filters.every((f) => t.name.includes(f)));
  if (targets.length === 0) throw new Error(`No slides match: ${filters.join(" ")}`);

  await mkdir(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });

  try {
    for (const t of targets) {
      // "load", not "networkidle": the dev server keeps a live-reload socket open.
      const res = await page.goto(base + t.path, { waitUntil: "load" });
      if (!res?.ok()) throw new Error(`${t.path} returned ${res?.status()} — is the app running at ${base}?`);
      await page.evaluate(() => document.fonts.ready);
      // The dev server's floating Next.js badge sits over the slide's corner.
      await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((el) => el.remove()));
      await page.locator("[data-slide-id]").screenshot({ path: path.join(out, `${t.name}.png`) });
      console.log(`✓ ${t.name}`);
    }
  } finally {
    await browser.close();
  }

  const sheet = `<!doctype html><meta charset="utf-8"><title>Slide previews</title>
<style>body{font:14px system-ui;margin:24px;background:#eee}div{display:grid;grid-template-columns:repeat(auto-fill,minmax(480px,1fr));gap:16px}
figure{margin:0}img{width:100%;display:block;box-shadow:0 1px 3px #0003}figcaption{font-family:monospace;color:#555;margin-top:4px}</style>
<div>${targets.map((t) => `<figure><img src="${t.name}.png" alt=""><figcaption>${t.name}</figcaption></figure>`).join("")}</div>`;
  await writeFile(path.join(out, "index.html"), sheet);
  console.log(`\n${targets.length} slides → ${path.resolve(out)}/index.html`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
