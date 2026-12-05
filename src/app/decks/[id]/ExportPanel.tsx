"use client";

import { useEffect, useRef, useState } from "react";
import { startExport } from "./actions";

type Format = "pptx" | "pdf";
type State =
  | { kind: "idle" }
  | { kind: "working"; exportId: string }
  | { kind: "done"; exportId: string; sizeBytes: number | null }
  | { kind: "error"; message: string };

export interface LastExport {
  id: string;
  status: string;
  sizeBytes: number | null;
  error: string | null;
}

const LABEL: Record<Format, string> = { pptx: "PowerPoint (.pptx)", pdf: "PDF" };
const POLL_MS = 1500;

const size = (bytes: number | null) =>
  bytes == null ? "" : bytes > 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`;

const downloadUrl = (id: string) => `/api/exports/${id}/download`;

function initial(last: LastExport | undefined): State {
  if (!last) return { kind: "idle" };
  if (last.status === "done") return { kind: "done", exportId: last.id, sizeBytes: last.sizeBytes };
  if (last.status === "queued" || last.status === "running") return { kind: "working", exportId: last.id };
  return { kind: "idle" };
}

function ExportRow({ deckId, format, last }: { deckId: string; format: Format; last?: LastExport }) {
  const [state, setState] = useState<State>(() => initial(last));
  // Start the download automatically only for an export made in this visit.
  const autoDownload = useRef(false);

  useEffect(() => {
    if (state.kind !== "working") return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const res = await fetch(`/api/exports/${state.exportId}`, { cache: "no-store" });
        if (res.ok) {
          const row = (await res.json()) as { status: string; error: string | null; sizeBytes: number | null };
          if (stopped) return;
          if (row.status === "done") {
            setState({ kind: "done", exportId: state.exportId, sizeBytes: row.sizeBytes });
            if (autoDownload.current) window.location.assign(downloadUrl(state.exportId));
            return;
          }
          if (row.status === "failed") {
            setState({ kind: "error", message: row.error ?? "The export failed. Please try again." });
            return;
          }
        }
      } catch {
        // Network blip: keep polling.
      }
      if (!stopped) timer = setTimeout(tick, POLL_MS);
    };
    timer = setTimeout(tick, POLL_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [state]);

  const start = async () => {
    autoDownload.current = true;
    setState({ kind: "working", exportId: "" });
    const res = await startExport({ deckId, format });
    setState("error" in res ? { kind: "error", message: res.error } : { kind: "working", exportId: res.exportId });
  };

  const button = "rounded-full border border-zinc-300 px-4 py-1.5 text-sm hover:border-zinc-500 disabled:opacity-60 dark:border-zinc-700";
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <span className="font-medium">{LABEL[format]}</span>
      <span className="flex flex-wrap items-center gap-3 text-sm" aria-live="polite">
        {state.kind === "working" && <span className="text-zinc-500">Preparing…</span>}
        {state.kind === "error" && <span className="text-red-700 dark:text-red-300">{state.message}</span>}
        {state.kind === "done" && (
          <a href={downloadUrl(state.exportId)} className="font-medium underline underline-offset-4">
            Download{state.sizeBytes ? ` (${size(state.sizeBytes)})` : ""}
          </a>
        )}
        <button type="button" onClick={start} disabled={state.kind === "working"} className={button}>
          {state.kind === "done" ? "Export again" : "Export"}
        </button>
      </span>
    </li>
  );
}

/** PPTX and PDF export for a ready deck. */
export function ExportPanel({ deckId, last }: { deckId: string; last: Partial<Record<Format, LastExport>> }) {
  return (
    <section className="rounded-lg border border-zinc-200 px-4 dark:border-zinc-800" aria-label="Export">
      <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {(["pptx", "pdf"] as const).map((f) => (
          <ExportRow key={f} deckId={deckId} format={f} last={last[f]} />
        ))}
      </ul>
    </section>
  );
}
