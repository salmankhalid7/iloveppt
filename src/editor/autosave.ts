import type { Slide } from "@/slides/schema";

/**
 * Autosave for the editor (PLAN.md Phase 4). Every change is queued; while a
 * save is in flight newer changes collapse into one (only the latest state
 * matters), network failures retry with backoff, and a version conflict or a
 * rejected save stops saving so nothing is silently overwritten.
 */

export type Snapshot = "ai_edit" | "restore";

export type SaveOutcome =
  | { ok: true; updatedAt: string }
  | { ok: false; reason: "conflict" | "invalid" | "not_found" | "not_ready"; message?: string };

export type AutosaveState = "saved" | "saving" | "retrying" | "error" | "conflict";

export interface AutosaveOptions<R extends SaveOutcome> {
  save(slides: Slide[], version: string, snapshot?: Snapshot): Promise<R>;
  version: string;
  onState(state: AutosaveState): void;
  onSaved?(result: Extract<R, { ok: true }>): void;
  /** Wait before each retry after a network failure (the last one repeats). */
  retryDelaysMs?: number[];
  setTimer?(fn: () => void, ms: number): unknown;
  clearTimer?(handle: unknown): void;
}

export class Autosaver<R extends SaveOutcome = SaveOutcome> {
  private pending: { slides: Slide[]; snapshot?: Snapshot } | null = null;
  private running = false;
  private retryTimer: unknown = null;
  private attempt = 0;
  private stopped = false;
  private version: string;
  private readonly delays: number[];
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly clearTimer: (handle: unknown) => void;

  constructor(private readonly opts: AutosaveOptions<R>) {
    this.version = opts.version;
    this.delays = opts.retryDelaysMs ?? [1000, 3000, 10000, 30000];
    this.setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = opts.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  }

  /** Save this state of the deck (after any in-flight save). */
  queue(slides: Slide[], snapshot?: Snapshot): void {
    if (this.stopped) return;
    // A snapshot asked for by a skipped state still applies: it keeps the deck as it was before that change.
    this.pending = { slides, snapshot: this.pending?.snapshot ?? snapshot };
    if (!this.running && !this.retryTimer) void this.run();
  }

  /** True while there's a change the server doesn't have yet. */
  get unsaved(): boolean {
    return !this.stopped && (this.running || this.pending !== null || this.retryTimer !== null);
  }

  get blocked(): boolean {
    return this.stopped;
  }

  /** Retry now (e.g. the browser came back online). */
  retryNow(): void {
    if (this.retryTimer && !this.stopped) {
      this.clearTimer(this.retryTimer);
      this.retryTimer = null;
      void this.run();
    }
  }

  private async run(): Promise<void> {
    this.running = true;
    while (this.pending && !this.stopped) {
      const job = this.pending;
      this.pending = null;
      this.opts.onState("saving");
      let result: R;
      try {
        result = await this.opts.save(job.slides, this.version, job.snapshot);
      } catch {
        // Network or server error: keep the newest state (with any snapshot) and try again later.
        // queue() may have run while we awaited (TS can't see that).
        const newer = this.pending as typeof job | null;
        this.pending = { slides: newer?.slides ?? job.slides, snapshot: job.snapshot ?? newer?.snapshot };
        const delay = this.delays[Math.min(this.attempt, this.delays.length - 1)];
        this.attempt++;
        this.running = false;
        this.opts.onState("retrying");
        this.retryTimer = this.setTimer(() => {
          this.retryTimer = null;
          void this.run();
        }, delay);
        return;
      }
      this.attempt = 0;
      if (result.ok) {
        this.version = result.updatedAt;
        this.opts.onSaved?.(result as Extract<R, { ok: true }>);
      } else {
        // A conflict or a rejected save: stop, so nothing overwrites newer work.
        this.stopped = true;
        this.pending = null;
        this.running = false;
        this.opts.onState(result.reason === "conflict" ? "conflict" : "error");
        return;
      }
    }
    this.running = false;
    if (!this.stopped) this.opts.onState("saved");
  }
}
