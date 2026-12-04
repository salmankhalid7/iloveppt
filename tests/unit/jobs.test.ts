import { describe, expect, it, vi } from "vitest";
import type { GenerationState, GenerationStore } from "@/ai/generateDeck";
import { runGenerateDeckJob } from "@/jobs/generateDeckJob";
import { directDatabaseUrl, GenerateDeckJobSchema, QUEUE_OPTIONS, QUEUES, workerEnabled } from "@/jobs/queue";

vi.mock("@/ai/generateDeck", async (orig) => ({
  ...(await orig<typeof import("@/ai/generateDeck")>()),
  generateDeck: vi.fn(async () => undefined),
}));
const { generateDeck } = await import("@/ai/generateDeck");

const job = {
  userId: "user_a",
  deckId: "11111111-1111-4111-8111-111111111111",
  brief: {
    sourceDocId: "22222222-2222-4222-8222-222222222222",
    audience: "Investors",
    goal: "Raise",
    slideCount: 10,
    styleFamily: "consulting" as const,
  },
};

function store() {
  const failed: GenerationState[] = [];
  const s: GenerationStore = { progress: async () => {}, finish: async () => {}, fail: async (st) => void failed.push(st) };
  return { s, failed };
}

describe("directDatabaseUrl", () => {
  it("drops -pooler from a Neon host and makes full TLS verification explicit", () => {
    const url = directDatabaseUrl({
      DATABASE_URL: "postgresql://u:p@ep-cool-123-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require",
    });
    expect(url).toContain("@ep-cool-123.us-east-1.aws.neon.tech/");
    expect(url).toContain("sslmode=verify-full");
    expect(url).toContain("channel_binding=require");
  });

  it("prefers an explicit unpooled URL", () => {
    expect(directDatabaseUrl({ DATABASE_URL: "postgresql://x@a-pooler.b/db", DATABASE_URL_UNPOOLED: "postgresql://y@direct/db" })).toBe(
      "postgresql://y@direct/db",
    );
  });

  it("fails clearly without a database URL", () => {
    expect(() => directDatabaseUrl({})).toThrow("DATABASE_URL is not set");
  });
});

describe("queue config", () => {
  it("is off unless WORKER_ENABLED=1", () => {
    const before = process.env.WORKER_ENABLED;
    process.env.WORKER_ENABLED = "";
    expect(workerEnabled()).toBe(false);
    process.env.WORKER_ENABLED = "1";
    expect(workerEnabled()).toBe(true);
    process.env.WORKER_ENABLED = before;
  });

  it("retries a dead generation once, after it's been silent longer than a deck takes", () => {
    expect(QUEUE_OPTIONS[QUEUES.generateDeck]).toMatchObject({ retryLimit: 1, expireInSeconds: 600 });
  });

  it("validates job payloads", () => {
    expect(GenerateDeckJobSchema.safeParse(job).success).toBe(true);
    expect(GenerateDeckJobSchema.safeParse({ ...job, deckId: "nope" }).success).toBe(false);
  });
});

describe("runGenerateDeckJob", () => {
  it("loads the owner's source and runs the pipeline", async () => {
    const { s } = store();
    const loadSource = vi.fn(async () => "Some source text.");
    await runGenerateDeckJob(job, { loadSource, store: () => s });
    expect(loadSource).toHaveBeenCalledWith("user_a", job.deckId);
    expect(generateDeck).toHaveBeenCalledWith("user_a", job.brief, "Some source text.", s, undefined);
  });

  it("fails the deck (without throwing, so no retry) when the source is gone", async () => {
    const { s, failed } = store();
    vi.mocked(generateDeck).mockClear();
    await runGenerateDeckJob(job, { loadSource: async () => null, store: () => s });
    expect(generateDeck).not.toHaveBeenCalled();
    expect(failed[0]).toMatchObject({ stage: "failed", error: expect.stringContaining("source document") });
  });

  it("rejects malformed jobs", async () => {
    const { s } = store();
    await expect(runGenerateDeckJob({ userId: "x" }, { loadSource: async () => "", store: () => s })).rejects.toThrow();
  });
});
