import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { verifySlide, type SlideVerification } from "@/ai/grounding";
import { splitSentences } from "@/ai/sentences";
import { ConfirmDeleteButton } from "@/components/ConfirmDeleteButton";
import { getOwnedDeck } from "@/lib/auth";
import { effectiveStatus } from "@/lib/generation";
import { getOwnedSourceDoc } from "@/lib/sources";
import { ScaledSlide } from "@/slides/ScaledSlide";
import { SlideView } from "@/slides/SlideView";
import { STYLE_FAMILIES } from "@/slides/tokens";
import { deleteDeckAndLeave } from "./actions";
import { latestOwnedExports } from "@/lib/exports";
import { ExportPanel } from "./ExportPanel";
import { GenerationProgress } from "./GenerationProgress";
import { SourcesPanel } from "./SourcesPanel";

// PDF export runs after the export action responds when there's no worker (local dev).
export const maxDuration = 120;

export default function DeckPage({ params }: PageProps<"/decks/[id]">) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <Link href="/dashboard" className="text-sm text-zinc-500 hover:underline">
        ← All decks
      </Link>
      <Suspense fallback={<p className="text-zinc-500">Loading deck…</p>}>
        <DeckContent params={params} />
      </Suspense>
    </div>
  );
}

async function DeckContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const deck = await getOwnedDeck(id);
  if (!deck) notFound();
  const status = effectiveStatus(deck.status, deck.generation);

  if (status.status === "generating") {
    return (
      <>
        <h1 className="text-2xl font-semibold tracking-tight">{deck.title}</h1>
        <GenerationProgress deckId={deck.id} initial={status} />
      </>
    );
  }

  if (status.status === "failed") {
    return (
      <>
        <h1 className="text-2xl font-semibold tracking-tight">{deck.title}</h1>
        <section role="alert" className="flex flex-col gap-4 rounded-lg border border-red-200 bg-red-50 p-6 dark:border-red-900 dark:bg-red-950">
          <h2 className="font-semibold text-red-900 dark:text-red-200">This deck couldn&apos;t be generated</h2>
          <p className="text-sm text-red-900 dark:text-red-200">{status.generation?.error ?? "Something went wrong."}</p>
          <div className="flex items-center gap-4">
            <Link
              href={deck.sourceDocId ? `/decks/new?source=${deck.sourceDocId}` : "/decks/new"}
              className="rounded-full bg-foreground px-4 py-2 text-sm text-background"
            >
              Try again
            </Link>
            <ConfirmDeleteButton id={deck.id} name={deck.title} action={deleteDeckAndLeave} />
          </div>
        </section>
      </>
    );
  }

  // Number check: link every number to the cited source sentences (same
  // splitter as generation, so sentence ids line up).
  const source = deck.sourceDocId ? await getOwnedSourceDoc(deck.sourceDocId) : null;
  const sentences = source ? splitSentences(source.text) : null;
  const checks: (SlideVerification | null)[] = deck.slides.map((s) => (sentences ? verifySlide(s, sentences) : null));
  const unverified = checks.flatMap((c, i) => (c && c.unverified.length ? [i] : []));

  const report = status.generation?.report;
  const attention = [
    ...new Set([...(report?.fallbacks ?? []), ...(report?.overflowing.map((o) => o.index) ?? []), ...unverified]),
  ].sort((a, b) => a - b);

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{deck.title}</h1>
        <p className="text-sm text-zinc-500">
          {deck.slides.length} slides · {STYLE_FAMILIES[deck.styleFamily].name}
          {report ? ` · generated in ${report.seconds}s` : ""} · editing arrives in a later release
        </p>
      </header>
      {attention.length > 0 && (
        <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {attention.length === 1 ? "Slide" : "Slides"} {attention.map((i) => i + 1).join(", ")}{" "}
          {attention.length === 1 ? "needs" : "need"} a look (text that didn&apos;t fit, a slide the AI couldn&apos;t
          fully write, or a number not found in the source).
        </p>
      )}
      <ExportPanel
        deckId={deck.id}
        last={Object.fromEntries(
          Object.entries(await latestOwnedExports(deck.id)).map(([f, r]) => [f, { id: r!.id, status: r!.status, sizeBytes: r!.sizeBytes, error: r!.error }]),
        )}
      />
      {deck.sourceDocId && !source && (
        <p className="text-sm text-zinc-500">The source document was deleted, so numbers can&apos;t be checked against it.</p>
      )}
      <ol className="flex flex-col gap-6">
        {deck.slides.map((slide, i) => (
          <li key={slide.id} className="flex flex-col gap-1">
            <ScaledSlide className="rounded-md shadow-sm ring-1 ring-black/10 dark:ring-white/10">
              <SlideView slide={slide} family={deck.styleFamily} />
            </ScaledSlide>
            <span className={`text-xs ${attention.includes(i) ? "font-medium text-amber-700 dark:text-amber-300" : "text-zinc-500"}`}>
              {i + 1}
              {attention.includes(i) ? " · needs a look" : ""}
            </span>
            {checks[i] && <SourcesPanel slideNumber={i + 1} verification={checks[i]!} />}
          </li>
        ))}
      </ol>
    </>
  );
}
