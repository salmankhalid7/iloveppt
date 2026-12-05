"use client";

import { useState } from "react";
import type { z } from "zod";
import { ChartSchema, LIMITS } from "@/slides/schema";

type Chart = z.infer<typeof ChartSchema>;

const KINDS: { value: Chart["kind"]; label: string }[] = [
  { value: "column", label: "Columns" },
  { value: "bar", label: "Bars" },
  { value: "line", label: "Line" },
  { value: "pie", label: "Pie" },
];

const INPUT = "w-full min-w-0 rounded border border-zinc-300 bg-transparent px-2 py-1 text-sm tabular-nums dark:border-zinc-700";

/**
 * Edit a chart's data as a small table: one row per category, one column per
 * series. Applied only when it passes the chart rules (the same schema the
 * AI and exports use), so the PPTX chart always gets valid data.
 */
export function ChartEditor({ chart, disabled, onApply }: { chart: Chart; disabled: boolean; onApply(chart: Chart): void }) {
  const [draft, setDraft] = useState(() => ({
    kind: chart.kind,
    unit: chart.unit ?? "",
    highlight: chart.highlight,
    categories: [...chart.categories],
    series: chart.series.map((s) => ({ name: s.name, values: s.values.map(String) })),
  }));
  const [open, setOpen] = useState(false);

  const parsed = ChartSchema.safeParse({
    kind: draft.kind,
    unit: draft.unit.trim() || undefined,
    highlight: draft.highlight,
    categories: draft.categories,
    series: draft.series.map((s) => ({ name: s.name, values: s.values.map((v) => (v.trim() === "" ? Number.NaN : Number(v.replace(/,/g, "")))) })),
  });
  const error = parsed.success ? null : parsed.error.issues[0];

  const set = (fn: (d: typeof draft) => void) =>
    setDraft((d) => {
      const next = structuredClone(d);
      fn(next);
      return next;
    });

  if (!open) {
    return (
      <button type="button" disabled={disabled} onClick={() => setOpen(true)} className="self-start rounded-full px-3 py-1 text-sm ring-1 ring-zinc-300 hover:bg-zinc-50 disabled:opacity-50 dark:ring-zinc-700 dark:hover:bg-zinc-900">
        Edit chart data
      </button>
    );
  }

  return (
    <section aria-label="Chart data" className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-zinc-500">
          Chart
          <select value={draft.kind} onChange={(e) => set((d) => void (d.kind = e.target.value as Chart["kind"]))} className={INPUT}>
            {KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex w-28 flex-col gap-1 text-xs text-zinc-500">
          Unit
          <input value={draft.unit} maxLength={12} placeholder="%, $M" onChange={(e) => set((d) => void (d.unit = e.target.value))} className={INPUT} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-zinc-500">
          Highlight
          <select
            value={draft.highlight ?? ""}
            onChange={(e) => set((d) => void (d.highlight = e.target.value === "" ? undefined : Number(e.target.value)))}
            className={INPUT}
          >
            <option value="">None</option>
            {draft.categories.map((c, i) => (
              <option key={i} value={i}>
                {c || `Row ${i + 1}`}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="overflow-x-auto">
        <table className="text-sm">
          <thead>
            <tr>
              <th className="px-1 pb-1 text-left text-xs font-medium text-zinc-500">Category</th>
              {draft.series.map((s, j) => (
                <th key={j} className="px-1 pb-1">
                  <div className="flex items-center gap-1">
                    <input aria-label={`Series ${j + 1} name`} value={s.name} maxLength={30} onChange={(e) => set((d) => void (d.series[j].name = e.target.value))} className={INPUT} />
                    {draft.series.length > 1 && (
                      <button type="button" aria-label={`Remove series ${s.name || j + 1}`} onClick={() => set((d) => void d.series.splice(j, 1))} className="px-1 text-zinc-500 hover:text-red-700">
                        ×
                      </button>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {draft.categories.map((c, i) => (
              <tr key={i}>
                <td className="px-1 py-0.5">
                  <div className="flex items-center gap-1">
                    <input
                      aria-label={`Category ${i + 1}`}
                      value={c}
                      maxLength={24}
                      onChange={(e) => set((d) => void (d.categories[i] = e.target.value))}
                      className={INPUT}
                    />
                    {draft.categories.length > 2 && (
                      <button
                        type="button"
                        aria-label={`Remove ${c || `row ${i + 1}`}`}
                        onClick={() =>
                          set((d) => {
                            d.categories.splice(i, 1);
                            d.series.forEach((s) => s.values.splice(i, 1));
                            if (d.highlight !== undefined) d.highlight = d.highlight === i ? undefined : d.highlight > i ? d.highlight - 1 : d.highlight;
                          })
                        }
                        className="px-1 text-zinc-500 hover:text-red-700"
                      >
                        ×
                      </button>
                    )}
                  </div>
                </td>
                {draft.series.map((s, j) => (
                  <td key={j} className="px-1 py-0.5">
                    <input
                      aria-label={`${c || `Row ${i + 1}`}, ${s.name || `series ${j + 1}`}`}
                      inputMode="decimal"
                      value={s.values[i] ?? ""}
                      onChange={(e) => set((d) => void (d.series[j].values[i] = e.target.value))}
                      className={`${INPUT} w-24 text-right`}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap gap-2 text-sm">
        <button
          type="button"
          disabled={draft.categories.length >= LIMITS.chartMaxCategories}
          onClick={() =>
            set((d) => {
              d.categories.push(`Item ${d.categories.length + 1}`);
              d.series.forEach((s) => s.values.push("0"));
            })
          }
          className="rounded-full px-3 py-1 ring-1 ring-zinc-300 disabled:opacity-40 dark:ring-zinc-700"
        >
          + Row
        </button>
        <button
          type="button"
          disabled={draft.series.length >= LIMITS.chartMaxSeries || draft.kind === "pie"}
          onClick={() => set((d) => void d.series.push({ name: `Series ${d.series.length + 1}`, values: d.categories.map(() => "0") }))}
          className="rounded-full px-3 py-1 ring-1 ring-zinc-300 disabled:opacity-40 dark:ring-zinc-700"
        >
          + Series
        </button>
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {error.path.includes("values") && error.code === "invalid_type" ? "Every value needs to be a number." : error.message}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={disabled || !parsed.success}
          onClick={() => {
            if (!parsed.success) return;
            onApply(parsed.data);
            setOpen(false);
          }}
          className="rounded-full bg-foreground px-4 py-1.5 text-sm text-background disabled:opacity-50"
        >
          Apply
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-full px-4 py-1.5 text-sm ring-1 ring-zinc-300 dark:ring-zinc-700">
          Cancel
        </button>
      </div>
    </section>
  );
}
