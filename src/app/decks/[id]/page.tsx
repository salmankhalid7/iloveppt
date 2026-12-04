import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getOwnedDeck } from "@/lib/auth";

export default function DeckPage({ params }: PageProps<"/decks/[id]">) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-6 py-10">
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
      <h1 className="text-2xl font-semibold tracking-tight">{deck.title}</h1>
      <p className="text-zinc-600 dark:text-zinc-400">The editor arrives in Phase 4.</p>
    </>
  );
}
