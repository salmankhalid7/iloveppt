/**
 * iloveppt background worker (PLAN.md §4). Runs on Railway or Fly, not Vercel.
 *
 *   npm run worker        # local: reads .env.local
 *
 * Needs DATABASE_URL (or DATABASE_URL_UNPOOLED) and ANTHROPIC_API_KEY.
 * Jobs: generate-deck (AI pipeline), export-deck (PPTX/PDF → storage).
 */
import { createServer } from "node:http";
import { config } from "dotenv";
import { PgBoss } from "pg-boss";
import { exportJobDeps } from "@/jobs/exportDeps";
import { runExportJob } from "@/jobs/exportJob";
import { reviewGeneratedDeck } from "@/lib/qualityStore";
import { runGenerateDeckJob } from "@/jobs/generateDeckJob";
import { directDatabaseUrl, QUEUE_OPTIONS, QUEUES } from "@/jobs/queue";
import { dbGenerationStore, loadGenerationSource } from "@/lib/generationStore";

// Local runs read .env.local; on Railway/Fly the variables come from the platform.
// (The db client reads DATABASE_URL lazily, so loading here is early enough.)
config({ path: ".env.local", quiet: true });

const CONCURRENCY = Number(process.env.WORKER_CONCURRENCY ?? 2);

async function main() {
  const boss = new PgBoss({
    connectionString: directDatabaseUrl(),
    application_name: "iloveppt-worker",
  });
  boss.on("error", (err) => console.error("[worker] pg-boss error", err));

  await boss.start(); // creates/migrates the pgboss schema on first run

  for (const [name, options] of Object.entries(QUEUE_OPTIONS)) {
    if (!(await boss.getQueue(name))) await boss.createQueue(name, options);
  }

  let active = 0;
  await boss.work(QUEUES.generateDeck, { localConcurrency: CONCURRENCY }, async ([job]) => {
    active++;
    const started = Date.now();
    console.log(`[worker] generate-deck ${job.id} started`);
    try {
      await runGenerateDeckJob(job.data, {
        loadSource: loadGenerationSource,
        store: dbGenerationStore,
        // QUALITY_VISION=0 turns the AI visual review off (it costs a strong-model call per 6 slides).
        review: process.env.QUALITY_VISION === "0" ? undefined : (userId, deckId) => reviewGeneratedDeck(userId, deckId, process.env.RENDER_BASE_URL ?? "http://localhost:3000"),
      });
      console.log(`[worker] generate-deck ${job.id} done in ${Math.round((Date.now() - started) / 1000)}s`);
    } finally {
      active--;
    }
  });

  await boss.work(QUEUES.exportDeck, { localConcurrency: CONCURRENCY }, async ([job]) => {
    active++;
    const started = Date.now();
    try {
      await runExportJob(job.data, exportJobDeps());
      console.log(`[worker] export-deck ${job.id} done in ${Date.now() - started}ms`);
    } finally {
      active--;
    }
  });

  // Health check for Railway/Fly: 200 while the process is serving.
  const port = Number(process.env.PORT ?? 8080);
  const health = createServer((_req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, active }));
  }).listen(port, () => console.log(`[worker] ready: ${CONCURRENCY} at a time, health on :${port}`));

  // Graceful shutdown: finish running jobs (up to 60 s), then exit.
  let stopping = false;
  for (const signal of ["SIGTERM", "SIGINT"] as const) {
    process.on(signal, async () => {
      if (stopping) return;
      stopping = true;
      console.log(`[worker] ${signal}: finishing ${active} job(s)…`);
      health.close();
      await boss.stop({ graceful: true, timeout: 60_000 });
      process.exit(0);
    });
  }
}

main().catch((err) => {
  console.error("[worker] failed to start", err);
  process.exit(1);
});
