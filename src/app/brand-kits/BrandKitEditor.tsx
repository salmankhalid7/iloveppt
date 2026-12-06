"use client";

import { useState, useTransition } from "react";
import type { BrandKitSummary } from "@/lib/brandKits";
import { ScaledSlide } from "@/slides/ScaledSlide";
import { SAMPLE_SLIDES } from "@/slides/fixtures";
import { STYLE_FAMILIES, HEADING_FONTS, type Brand, type HeadingFont } from "@/slides/tokens";
import type { StyleFamily } from "@/slides/schema";
import { SlideView } from "@/slides/SlideView";
import type { Hex } from "@/slides/color";
import { createBrandKit, deleteBrandKit, extractSiteColors, removeLogo, updateBrandKit, uploadLogo } from "./actions";

const HEX = /^#[0-9a-fA-F]{6}$/;
const PREVIEW = [SAMPLE_SLIDES.find((s) => s.type === "title")!, SAMPLE_SLIDES.find((s) => s.type === "section_divider")!, SAMPLE_SLIDES.find((s) => s.type === "chart_takeaway")!];

/** Create or edit a brand kit, with a live preview on real slides. */
export function BrandKitEditor({ kit, onDone }: { kit?: BrandKitSummary; onDone?: () => void }) {
  const [name, setName] = useState(kit?.name ?? "");
  const [primary, setPrimary] = useState(kit?.primary ?? "");
  const [accent, setAccent] = useState(kit?.accent ?? "");
  const [headingFont, setHeadingFont] = useState<HeadingFont | "">(kit?.headingFont ?? "");
  const [family, setFamily] = useState<StyleFamily>("consulting");
  const [site, setSite] = useState("");
  const [palette, setPalette] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const input = {
    name,
    primary: HEX.test(primary) ? primary.toUpperCase() : null,
    accent: HEX.test(accent) ? accent.toUpperCase() : null,
    headingFont: headingFont || null,
  };
  const brand: Brand = {
    primary: (input.primary as Hex | null) ?? undefined,
    accent: (input.accent as Hex | null) ?? undefined,
    headingFont: input.headingFont ?? undefined,
    logo: kit?.logoUrl && kit.logoWidth && kit.logoHeight ? { url: kit.logoUrl, width: kit.logoWidth, height: kit.logoHeight } : undefined,
  };

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) =>
    start(async () => {
      setError(null);
      setSaved(false);
      const r = await fn().catch(() => ({ ok: false, error: "Something went wrong. Please try again." }));
      if (!r.ok) setError(r.error ?? "Something went wrong.");
      else after?.();
    });

  const colorField = (label: string, value: string, set: (v: string) => void) => (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      <span className="flex items-center gap-2">
        <input type="color" aria-label={`${label} picker`} value={HEX.test(value) ? value : "#000000"} onChange={(e) => set(e.target.value.toUpperCase())} className="h-9 w-12 rounded border border-zinc-300 dark:border-zinc-700" />
        <input
          value={value}
          onChange={(e) => set(e.target.value.trim())}
          placeholder="Keep the style's"
          maxLength={7}
          aria-label={`${label} hex`}
          className="w-32 rounded-md border border-zinc-300 bg-transparent px-2 py-1.5 font-mono text-sm dark:border-zinc-700"
        />
        {value && (
          <button type="button" onClick={() => set("")} className="text-xs text-zinc-500 hover:underline">
            Clear
          </button>
        )}
      </span>
      {value && !HEX.test(value) && <span className="text-xs text-red-700 dark:text-red-300">Use a colour like #1A2B3C</span>}
    </label>
  );

  return (
    <div className="flex flex-col gap-5 rounded-lg border border-zinc-200 p-5 dark:border-zinc-800">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <label className="flex flex-col gap-1 text-sm">
            Name
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. Acme Corp" className="rounded-md border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700" />
          </label>
          {colorField("Primary colour", primary, setPrimary)}
          {colorField("Accent colour", accent, setAccent)}
          <label className="flex flex-col gap-1 text-sm">
            Heading font
            <select value={headingFont} onChange={(e) => setHeadingFont(e.target.value as HeadingFont | "")} className="rounded-md border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700">
              <option value="">Keep the style&apos;s</option>
              {Object.keys(HEADING_FONTS).map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </label>

          <form
            className="flex flex-col gap-2 text-sm"
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                const r = await extractSiteColors(site);
                if (r.ok) {
                  setPalette(r.colors.palette);
                  setPrimary(r.colors.primary ?? primary);
                  setAccent(r.colors.accent ?? accent);
                }
                return r;
              });
            }}
          >
            <span>Take colours from a website</span>
            <span className="flex gap-2">
              <input value={site} onChange={(e) => setSite(e.target.value)} placeholder="example.com" aria-label="Website address" className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-transparent px-3 py-1.5 dark:border-zinc-700" />
              <button type="submit" disabled={pending || site.trim().length < 4} className="rounded-full px-3 py-1.5 ring-1 ring-zinc-300 disabled:opacity-50 dark:ring-zinc-700">
                Get colours
              </button>
            </span>
            {palette.length > 0 && (
              <span className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                Found:
                {palette.map((c) => (
                  <button key={c} type="button" title={`Use ${c} as the primary colour`} onClick={() => setPrimary(c)} className="h-6 w-6 rounded-full ring-1 ring-black/10" style={{ background: c }}>
                    <span className="sr-only">Use {c}</span>
                  </button>
                ))}
              </span>
            )}
          </form>

          {kit && (
            <div className="flex flex-col gap-2 text-sm">
              <span>Logo (PNG, JPEG or WebP, up to 1 MB; shown on the title and closing slides)</span>
              {kit.logoUrl && (
                // eslint-disable-next-line @next/next/no-img-element -- the owner's own logo from an app route
                <img src={kit.logoUrl} alt={`${kit.name} logo`} className="h-10 w-auto max-w-48 self-start object-contain" />
              )}
              <span className="flex flex-wrap items-center gap-2">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  aria-label="Upload a logo"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const fd = new FormData();
                    fd.set("id", kit.id);
                    fd.set("logo", file);
                    run(() => uploadLogo(fd));
                    e.target.value = "";
                  }}
                  className="text-xs"
                />
                {kit.hasLogo && (
                  <button type="button" onClick={() => run(() => removeLogo(kit.id))} className="text-xs text-zinc-500 hover:underline">
                    Remove logo
                  </button>
                )}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            Preview on
            <select value={family} onChange={(e) => setFamily(e.target.value as StyleFamily)} aria-label="Preview style" className="rounded border border-zinc-300 bg-transparent px-1 py-0.5 dark:border-zinc-700">
              {(Object.keys(STYLE_FAMILIES) as StyleFamily[]).map((f) => (
                <option key={f} value={f}>
                  {STYLE_FAMILIES[f].name}
                </option>
              ))}
            </select>
            <span>Colours are adjusted where needed so text stays readable.</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {PREVIEW.map((s, i) => (
              <div key={s.id} className={`overflow-hidden rounded ring-1 ring-black/10 dark:ring-white/10 ${i === 0 ? "col-span-2" : ""}`} aria-hidden>
                <ScaledSlide>
                  <SlideView slide={s} family={{ family, brand }} />
                </ScaledSlide>
              </div>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={pending || !name.trim()}
          onClick={() =>
            run(
              () => (kit ? updateBrandKit(kit.id, input) : createBrandKit(input)),
              () => {
                setSaved(true);
                onDone?.();
              },
            )
          }
          className="rounded-full bg-foreground px-4 py-2 text-sm text-background disabled:opacity-50"
        >
          {pending ? "Saving…" : kit ? "Save changes" : "Create brand kit"}
        </button>
        {saved && <span className="text-sm text-zinc-500">Saved.</span>}
        {kit &&
          (confirmDelete ? (
            <span className="flex items-center gap-2 text-sm">
              Delete “{kit.name}”? Decks using it go back to their style&apos;s colours.
              <button type="button" onClick={() => run(() => deleteBrandKit(kit.id))} className="font-medium text-red-700 underline dark:text-red-300">
                Delete
              </button>
              <button type="button" onClick={() => setConfirmDelete(false)} className="underline">
                Keep
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => setConfirmDelete(true)} className="text-sm text-zinc-500 hover:underline">
              Delete kit
            </button>
          ))}
      </div>
    </div>
  );
}
