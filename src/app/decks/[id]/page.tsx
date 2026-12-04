import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getOwnedDeck } from "@/lib/auth";
import { ScaledSlide } from "@/slides/ScaledSlide";
import { SlideView } from "@/slides/SlideView";
import { STYLE_FAMILIES } from "@/slides/tokens";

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

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{deck.title}</h1>
        <p className="text-sm text-zinc-500">
          {deck.slides.length} slides · {STYLE_FAMILIES[deck.styleFamily].name} · editing arrives in a later release
        </p>
      </header>
      <ol className="flex flex-col gap-6">
        {deck.slides.map((slide, i) => (
          <li key={slide.id} className="flex flex-col gap-1">
            <ScaledSlide className="rounded-md shadow-sm ring-1 ring-black/10 dark:ring-white/10">
              <SlideView slide={slide} family={deck.styleFamily} />
            </ScaledSlide>
            <span className="text-xs text-zinc-500">{i + 1}</span>
          </li>
        ))}
      </ol>
    </>
  );
}
