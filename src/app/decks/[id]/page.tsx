import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { splitSentences } from "@/ai/sentences";
import { ConfirmDeleteButton } from "@/components/ConfirmDeleteButton";
import { getOwnedDeck } from "@/lib/auth";
import { brandFromKit, getOwnedBrandKit, listOwnedBrandKits } from "@/lib/brandKits";
import { reviewSlides } from "@/lib/deckReview";
import { effectiveStatus } from "@/lib/generation";
import { getOwnedSourceDoc } from "@/lib/sources";
import { STYLE_FAMILIES } from "@/slides/tokens";
import { deleteDeckAndLeave } from "./actions";
import { latestOwnedExports } from "@/lib/exports";
import { ExportPanel } from "./ExportPanel";
import { BrandPicker } from "./BrandPicker";
import { DeckEditor } from "./DeckEditor";
import { GenerationProgress } from "./GenerationProgress";

// PDF export runs after the export action responds when there's no worker (local dev).
export const maxDuration = 120;

export default function DeckPage({ params }: PageProps<"/decks/[id]">) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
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
  // Fit and numbers are checked fresh against the current text, not taken
  // from the generation report (the user may have edited since).
  const [kits, kit] = await Promise.all([listOwnedBrandKits(), deck.brandKitId ? getOwnedBrandKit(deck.brandKitId) : null]);
  const brand = kit ? await brandFromKit(kit, "web") : undefined;
  const look = brand ? { family: deck.styleFamily, brand } : deck.styleFamily;
  const review = reviewSlides(deck.slides, look, sentences);
  const report = status.generation?.report;
  const fallbacks = (report?.fallbacks ?? []).map((i) => deck.slides[i]?.id).filter((id): id is string => Boolean(id));
  const needsLook =
    fallbacks.length > 0 ||
    Object.keys(review.overflow).length > 0 ||
    Object.values(review.checks ?? {}).some((c) => c.unverified.length > 0);

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{deck.title}</h1>
          <p className="text-sm text-zinc-500">
            {STYLE_FAMILIES[deck.styleFamily].name}
            {report ? ` · generated in ${report.seconds}s` : ""}
          </p>
        </div>
        <BrandPicker deckId={deck.id} kits={kits.map((k) => ({ id: k.id, name: k.name }))} current={kit?.id ?? null} />
      </header>
      <ExportPanel
        deckId={deck.id}
        last={Object.fromEntries(
          Object.entries(await latestOwnedExports(deck.id)).map(([f, r]) => [f, { id: r!.id, status: r!.status, sizeBytes: r!.sizeBytes, error: r!.error }]),
        )}
      />
      {needsLook && (
        <p className="text-sm text-amber-800 dark:text-amber-200">
          Slides marked in amber need a look: text that didn&apos;t fit, a slide the AI couldn&apos;t fully write, or a number not
          found in the source.
        </p>
      )}
      {deck.sourceDocId && !source && (
        <p className="text-sm text-zinc-500">The source document was deleted, so numbers can&apos;t be checked against it.</p>
      )}
      <DeckEditor
        deckId={deck.id}
        family={look}
        initialSlides={deck.slides}
        initialVersion={deck.updatedAt.toISOString()}
        fallbacks={fallbacks}
        initialReview={review}
      />
    </>
  );
}
