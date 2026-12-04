import { Suspense } from "react";
import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { ensureUserRow, listOwnedDecks } from "@/lib/auth";

export const metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-8 px-6 py-10">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">Your decks</h1>
        <UserButton />
      </header>
      <Suspense fallback={<p className="text-zinc-500">Loading decks…</p>}>
        <DeckList />
      </Suspense>
    </div>
  );
}

async function DeckList() {
  await ensureUserRow();
  const decks = await listOwnedDecks();

  if (decks.length === 0) {
    return (
      <p className="text-zinc-600 dark:text-zinc-400">
        No decks yet. Deck creation arrives in Phase 2.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
      {decks.map((deck) => (
        <li key={deck.id} className="py-3">
          <Link href={`/decks/${deck.id}`} className="font-medium hover:underline">
            {deck.title}
          </Link>
          <span className="ml-3 text-sm text-zinc-500">
            updated {deck.updatedAt.toLocaleDateString()}
          </span>
        </li>
      ))}
    </ul>
  );
}
