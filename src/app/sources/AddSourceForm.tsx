"use client";

import { useActionState, useRef, useState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { addSource, type AddSourceState } from "./actions";

const MAX_MB = 4;

export function AddSourceForm() {
  const [state, formAction] = useActionState<AddSourceState, FormData>(addSource, {});
  const [mode, setMode] = useState<"file" | "paste">("file");
  const [tooBig, setTooBig] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  return (
    <form
      ref={form}
      action={async (fd) => {
        await formAction(fd);
        form.current?.reset();
      }}
      className="flex flex-col gap-4 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800"
    >
      <div role="tablist" className="flex gap-2 text-sm">
        {(["file", "paste"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`rounded-full px-3 py-1 ${mode === m ? "bg-foreground text-background" : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"}`}
          >
            {m === "file" ? "Upload a file" : "Paste text"}
          </button>
        ))}
      </div>

      {mode === "file" ? (
        <label className="flex flex-col gap-2 text-sm">
          <span className="text-zinc-600 dark:text-zinc-400">PDF, Word (.docx), .txt or .md — up to {MAX_MB} MB</span>
          <input
            type="file"
            name="file"
            required
            accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
            onChange={(e) => setTooBig((e.target.files?.[0]?.size ?? 0) > MAX_MB * 1024 * 1024)}
            className="text-sm file:mr-3 file:rounded-md file:border-0 file:bg-zinc-100 file:px-3 file:py-2 dark:file:bg-zinc-800"
          />
        </label>
      ) : (
        <label className="flex flex-col gap-2 text-sm">
          <span className="text-zinc-600 dark:text-zinc-400">Paste a memo, report or notes</span>
          <textarea
            name="text"
            required
            rows={8}
            className="rounded-md border border-zinc-300 bg-transparent p-3 text-sm dark:border-zinc-700"
          />
        </label>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton
          pendingLabel="Reading…"
          className="rounded-full bg-foreground px-4 py-2 text-sm text-background disabled:opacity-60"
        >
          Add document
        </SubmitButton>
        <p role="status" aria-live="polite" className="text-sm">
          {tooBig ? (
            <span className="text-red-700 dark:text-red-300">That file is over {MAX_MB} MB. Paste the text instead.</span>
          ) : state.error ? (
            <span className="text-red-700 dark:text-red-300">{state.error}</span>
          ) : state.added ? (
            <span className="text-zinc-600 dark:text-zinc-400">
              Added {state.added.filename} ({state.added.wordCount.toLocaleString("en-US")} words).
            </span>
          ) : null}
        </p>
      </div>
    </form>
  );
}
