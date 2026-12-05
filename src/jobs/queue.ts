import { PgBoss } from "pg-boss";
import { z } from "zod";
import { BriefSchema } from "@/ai/outline";
import { ExportJobSchema, type ExportJob } from "./exportJob";

/**
 * Background jobs (PLAN.md §4): pg-boss, a job queue stored in Postgres, so
 * there's no extra service to pay for. The web app sends jobs; the worker
 * process (worker/index.ts, on Railway or Fly) runs them.
 */

export const QUEUES = {
  generateDeck: "generate-deck",
  exportDeck: "export-deck",
} as const;

/** Payload of a generate-deck job. Validated again by the worker. */
export const GenerateDeckJobSchema = z.object({
  userId: z.string().min(1),
  deckId: z.uuid(),
  brief: BriefSchema,
});
export type GenerateDeckJob = z.infer<typeof GenerateDeckJobSchema>;

/** Queue settings, applied by the worker when it starts. */
export const QUEUE_OPTIONS = {
  [QUEUES.generateDeck]: {
    // A deck takes 1–3 minutes; a job silent for 10 minutes is retried once.
    expireInSeconds: 600,
    retryLimit: 1,
    retryDelay: 30,
    retentionSeconds: 7 * 24 * 3600,
  },
  [QUEUES.exportDeck]: {
    // PPTX takes about a second, PDF a few; retry once if the worker dies.
    expireInSeconds: 300,
    retryLimit: 1,
    retryDelay: 10,
    retentionSeconds: 7 * 24 * 3600,
  },
} as const;

/** Send jobs to the worker instead of running them in the web request. */
export function workerEnabled(): boolean {
  return process.env.WORKER_ENABLED === "1";
}

/**
 * pg-boss needs a direct Postgres connection (LISTEN/NOTIFY, advisory locks),
 * which Neon's pooler doesn't support. Use DATABASE_URL_UNPOOLED, or derive it
 * from DATABASE_URL by dropping "-pooler" from the host.
 */
export function directDatabaseUrl(env: Record<string, string | undefined> = process.env): string {
  const explicit = env.DATABASE_URL_UNPOOLED?.trim();
  if (explicit) return explicit;
  const pooled = env.DATABASE_URL?.trim();
  if (!pooled) throw new Error("DATABASE_URL is not set");
  const url = new URL(pooled);
  url.hostname = url.hostname.replace("-pooler.", ".");
  // node-postgres already treats "require" as full certificate verification;
  // say so explicitly (silences its deprecation warning, same behaviour).
  if (url.searchParams.get("sslmode") === "require") url.searchParams.set("sslmode", "verify-full");
  return url.toString();
}

let sender: Promise<PgBoss> | undefined;

/**
 * A small send-only pg-boss client for the web app: it doesn't run jobs,
 * maintenance or migrations (the worker owns those).
 */
function getSender(): Promise<PgBoss> {
  sender ??= (async () => {
    const boss = new PgBoss({
      connectionString: directDatabaseUrl(),
      max: 2,
      application_name: "iloveppt-web",
      supervise: false,
      schedule: false,
      migrate: false,
    });
    boss.on("error", (err) => console.error("pg-boss (web)", err));
    return boss.start();
  })().catch((err) => {
    sender = undefined; // let the next request retry the connection
    throw err;
  });
  return sender;
}

export async function enqueueExport(job: ExportJob): Promise<string> {
  const data = ExportJobSchema.parse(job);
  const boss = await getSender();
  const id = await boss.send(QUEUES.exportDeck, data, { singletonKey: data.exportId });
  if (!id) throw new Error(`export-deck job for ${data.exportId} was not queued`);
  return id;
}

export async function enqueueGenerateDeck(job: GenerateDeckJob): Promise<string> {
  const data = GenerateDeckJobSchema.parse(job);
  const boss = await getSender();
  // One job per deck, even if the action is retried.
  const id = await boss.send(QUEUES.generateDeck, data, { singletonKey: data.deckId });
  if (!id) throw new Error(`generate-deck job for ${data.deckId} was not queued`);
  return id;
}
