import { Suspense } from "react";
import { verifyRenderToken } from "@/lib/renderToken";
import { loadDeckForRender } from "@/lib/renderDeck";
import { PrintDeck } from "../PrintDeck";

// Print target for the export worker, never navigated to in the app.
export const instant = false;

/**
 * A user's deck, opened by the worker with a signed, short-lived token
 * (?token=…) instead of a session. The token names the deck and its owner.
 */
export default function PrintUserDeck({ params, searchParams }: PageProps<"/print/[deckId]">) {
  return (
    <Suspense>
      <Deck params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Deck({ params, searchParams }: Pick<PageProps<"/print/[deckId]">, "params" | "searchParams">) {
  const [{ deckId }, query] = await Promise.all([params, searchParams]);
  const token = typeof query.token === "string" ? query.token : undefined;
  const claim = verifyRenderToken(token);
  const deck = claim && claim.deckId === deckId ? await loadDeckForRender(claim.userId, claim.deckId) : null;
  // The response has already started streaming (status 200), so say "not
  // available" explicitly for the exporter instead of making it time out.
  // Bad tokens, other users' decks and missing decks all look the same.
  if (!deck) return <div data-print-error="unavailable" hidden />;
  return <PrintDeck deck={deck} />;
}
