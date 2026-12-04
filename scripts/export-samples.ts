/**
 * Export the sample decks to .pptx (and the gallery, one deck per style).
 *   npm run export:samples            # → previews/pptx/*.pptx
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { exportDeckToPptx } from "../src/export/pptx/write";
import { SAMPLE_SLIDES } from "../src/slides/fixtures";
import { SAMPLE_DECKS } from "../src/slides/samples";
import { StyleFamilySchema } from "../src/slides/schema";

async function main() {
  const out = process.argv[2] ?? "previews/pptx";
  await mkdir(out, { recursive: true });
  const decks = [
    ...SAMPLE_DECKS.map(({ slug, deck }) => ({ name: `deck-${slug}`, deck })),
    ...StyleFamilySchema.options.map((f) => ({ name: `gallery-${f}`, deck: { title: `Gallery ${f}`, styleFamily: f, slides: SAMPLE_SLIDES } })),
  ];
  for (const { name, deck } of decks) {
    const file = path.join(out, `${name}.pptx`);
    await writeFile(file, await exportDeckToPptx(deck));
    console.log(`✓ ${file} (${deck.slides.length} slides)`);
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
