import type { SlideVerification } from "@/ai/grounding";

/**
 * Under each slide: which source sentences it cites, which number comes from
 * which sentence, and a warning for numbers no cited sentence contains.
 */
export function SourcesPanel({ slideNumber, verification }: { slideNumber: number; verification: SlideVerification }) {
  const { cited, numbers, unverified } = verification;
  if (cited.length === 0 && numbers.length === 0) return null;

  return (
    <div className="flex flex-col gap-2 text-sm">
      {unverified.length > 0 && (
        <p role="alert" className="rounded-md bg-amber-50 px-3 py-2 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          <strong>Unverified {unverified.length === 1 ? "number" : "numbers"}:</strong>{" "}
          {unverified.map((n) => n.display).join(", ")} — not found in the sentences this slide cites.
        </p>
      )}
      {cited.length > 0 && (
        <details className="group rounded-md border border-zinc-200 dark:border-zinc-800">
          <summary className="cursor-pointer select-none px-3 py-2 text-zinc-600 dark:text-zinc-400">
            Sources · {cited.length} {cited.length === 1 ? "sentence" : "sentences"}
            {numbers.length > 0 && ` · ${numbers.length - unverified.length} of ${numbers.length} numbers verified`}
          </summary>
          <div className="flex flex-col gap-3 border-t border-zinc-200 px-3 py-3 dark:border-zinc-800">
            {numbers.length > 0 && (
              <ul className="flex flex-wrap gap-2" aria-label={`Numbers on slide ${slideNumber}`}>
                {numbers.map((n) => (
                  <li
                    key={n.value}
                    className={`rounded-full px-2.5 py-0.5 font-mono text-xs ${
                      n.sentenceIds.length
                        ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                        : "bg-amber-100 text-amber-900 dark:bg-amber-900 dark:text-amber-100"
                    }`}
                  >
                    {n.display} → {n.sentenceIds.length ? n.sentenceIds.map((id) => `[${id}]`).join(" ") : "no source"}
                  </li>
                ))}
              </ul>
            )}
            <ol className="flex flex-col gap-1.5">
              {cited.map((s) => (
                <li key={s.id} id={`s${slideNumber}-src-${s.id}`} className="flex gap-2 text-zinc-700 dark:text-zinc-300">
                  <span className="shrink-0 font-mono text-xs text-zinc-500">[{s.id}]</span>
                  <span>{s.text}</span>
                </li>
              ))}
            </ol>
          </div>
        </details>
      )}
    </div>
  );
}
