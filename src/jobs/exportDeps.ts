import "server-only";
import { track } from "@/lib/analytics";
import { exportDeckToPdf } from "@/export/pdf";
import { exportDeckToPptx } from "@/export/pptx/write";
import { updateExport } from "@/lib/exportStore";
import { loadDeckForRender } from "@/lib/renderDeck";
import { getStorage } from "@/lib/storage";
import type { ExportJobDeps } from "./exportJob";

/** The real dependencies of an export job (database, storage, renderers). */
export function exportJobDeps(): ExportJobDeps {
  const storage = getStorage();
  return {
    loadDeck: loadDeckForRender,
    track: (name, userId, props) => track(name, userId, props),
    buildPptx: (deck) => exportDeckToPptx(deck, deck.brand),
    buildPdf: async (job) => (await exportDeckToPdf(job, process.env.RENDER_BASE_URL ?? "http://localhost:3000")).pdf,
    put: (key, body, type) => storage.put(key, body, type),
    update: updateExport,
  };
}
