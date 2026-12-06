import { Suspense } from "react";
import { signedInHasBetaAccess } from "@/lib/beta";
import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { ConfirmDeleteButton } from "@/components/ConfirmDeleteButton";
import { SubmitButton } from "@/components/SubmitButton";
import { ensureUserRow, listOwnedDecks } from "@/lib/auth";
import { SAMPLE_DECKS } from "@/slides/samples";
import { ScaledSlide } from "@/slides/ScaledSlide";
import { SlideView } from "@/slides/SlideView";
import { STYLE_FAMILIES } from "@/slides/tokens";
import { deleteDeck, startFromSample } from "./actions";

export const metadata = { title: "Dashboard" };

const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

export default function DashboardPage() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-10 px-4 py-8 sm:px-6">
      <header className="flex items-center justify-between gap-4">
        <Link href="/" className="text-lg font-semibold tracking-tight">
          iloveppt
        </Link>
        <nav className="flex items-center gap-4 text-sm">
          <Link href="/sources" className="text-zinc-600 hover:underline dark:text-zinc-300">
            Source documents
          </Link>
          <Link href="/brand-kits" className="text-zinc-600 hover:underline dark:text-zinc-300">
            Brand kits
          </Link>
          <Link href="/usage" className="text-zinc-600 hover:underline dark:text-zinc-300">
            Usage
          </Link>
          <UserButton />
        </nav>
      </header>

      <Suspense>
        <BetaNotice />
      </Suspense>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium text-zinc-500">Start from a sample</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {SAMPLE_DECKS.map(({ slug, label, deck }) => (
            <form key={slug} action={startFromSample}>
              <input type="hidden" name="slug" value={slug} />
              <SubmitButton
                pendingLabel="Creating…"
                className="flex w-full flex-col items-start gap-1 rounded-lg border border-zinc-200 px-4 py-3 text-left transition hover:border-zinc-400 disabled:opacity-60 dark:border-zinc-800 dark:hover:border-zinc-600"
              >
                <span className="font-medium">{label}</span>
                <span className="text-sm text-zinc-500">
                  {deck.slides.length} slides · {STYLE_FAMILIES[deck.styleFamily].name}
                </span>
              </SubmitButton>
            </form>
          ))}
        </div>
        <p className="text-sm text-zinc-500">Generating decks from your own documents arrives in the next release.</p>
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold tracking-tight">Your decks</h1>
          <Link href="/decks/new" className="rounded-full bg-foreground px-4 py-2 text-sm font-medium text-background">
            New deck
          </Link>
        </div>
        <Suspense fallback={<p className="text-zinc-500">Loading decks…</p>}>
          <DeckGrid />
        </Suspense>
      </section>
    </div>
  );
}

async function DeckGrid() {
  await ensureUserRow();
  const decks = await listOwnedDecks();

  if (decks.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-zinc-300 px-6 py-10 text-center text-zinc-500 dark:border-zinc-700">
        No decks yet. Start from a sample above to see how iloveppt decks look.
      </p>
    );
  }

  return (
    <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {decks.map((deck) => (
        <li key={deck.id} className="flex flex-col gap-2">
          <Link href={`/decks/${deck.id}`} className="group flex flex-col gap-2">
            <div className="overflow-hidden rounded-md shadow-sm ring-1 ring-black/10 transition group-hover:ring-black/30 dark:ring-white/10 dark:group-hover:ring-white/30">
              {deck.firstSlide ? (
                <ScaledSlide>
                  <SlideView slide={deck.firstSlide} family={deck.styleFamily} />
                </ScaledSlide>
              ) : (
                <div className="flex aspect-video items-center justify-center bg-zinc-100 text-sm text-zinc-500 dark:bg-zinc-900">
                  {deck.status === "generating"
                    ? "Generating…"
                    : deck.status === "failed"
                      ? "Generation failed"
                      : deck.slideCount === 0
                        ? "Empty deck"
                        : "Preview unavailable"}
                </div>
              )}
            </div>
            <span className="font-medium group-hover:underline">{deck.title}</span>
          </Link>
          <div className="flex items-center justify-between text-sm text-zinc-500">
            <span>
              {deck.slideCount} slides · updated {dateFormat.format(deck.updatedAt)}
            </span>
            <ConfirmDeleteButton id={deck.id} name={deck.title} action={deleteDeck} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** While the private beta gate is on, uninvited users see where they stand (the server refuses new decks). */
async function BetaNotice() {
  if (await signedInHasBetaAccess()) return null;
  return (
    <p role="status" className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
      iloveppt is in private beta. You&apos;re signed up; we&apos;ll email you when your invite is ready. Until then you can look at the sample
      decks on the demo page.
    </p>
  );
}
