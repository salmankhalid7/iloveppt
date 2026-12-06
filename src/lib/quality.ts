import "server-only";
import { splitSentences } from "@/ai/sentences";
import { screenshotDeck } from "@/export/pdf";
import { getOwnedDeck } from "@/lib/auth";
import { loadBrandForRender } from "@/lib/brandStore";
import { aiConfigured } from "@/lib/generation";
import { withinRateLimit } from "@/lib/rateLimit";
import { getOwnedSourceDoc } from "@/lib/sources";
import { checkDeck, type Issue } from "@/quality/checks";
import { isFixable, qualityLoop } from "@/quality/loop";
import type { Slide } from "@/slides/schema";

/** AI-assisted checks (vision and/or fixes) per user per hour. */
export const QUALITY_RUNS_PER_HOUR = 20;

export type QualityCheckResult =
  | { ok: true; issues: (Issue & { fixable: boolean })[]; vision: boolean; slides?: Slide[]; fixed?: number }
  | { ok: false; message: string };

/**
 * Check one of the user's decks as it is saved. Code checks always run.
 * With `ai`, the vision check looks at the rendered slides (first round) and,
 * with `fix`, the fix loop proposes repaired slides for the editor to apply.
 */
export async function checkOwnedDeckQuality(deckId: string, opts: { ai: boolean; fix: boolean }): Promise<QualityCheckResult> {
  const deck = await getOwnedDeck(deckId);
  if (!deck) return { ok: false, message: "Deck not found." };
  if (deck.status !== "ready") return { ok: false, message: "This deck is still being generated." };
  const [source, brand] = await Promise.all([
    deck.sourceDocId ? getOwnedSourceDoc(deck.sourceDocId) : null,
    loadBrandForRender(deck.userId, deck.brandKitId, "none"),
  ]);
  const sentences = source ? splitSentences(source.text) : null;
  const look = brand ? { family: deck.styleFamily, brand } : deck.styleFamily;
  const tag = (issues: Issue[]) => issues.map((i) => ({ ...i, fixable: isFixable(i) }));

  if (!opts.ai && !opts.fix) return { ok: true, issues: tag(checkDeck(deck.slides, look, sentences)), vision: false };

  if (!aiConfigured()) return { ok: false, message: "AI checks aren't set up on this server yet (no AI key)." };
  if (!(await withinRateLimit(deck.userId, "vision_check", QUALITY_RUNS_PER_HOUR, 60 * 60 * 1000))) {
    return { ok: false, message: "That's a lot of AI checks this hour. Please wait a little." };
  }

  // The renderer shows the saved deck, so vision runs on the first round only.
  let rendered = false;
  const render = opts.ai
    ? async () => {
        if (rendered) return null;
        rendered = true;
        return screenshotDeck({ deckId: deck.id, userId: deck.userId }, process.env.RENDER_BASE_URL ?? "http://localhost:3000");
      }
    : undefined;

  try {
    const result = await qualityLoop({ userId: deck.userId, slides: deck.slides, look, sentences, render, maxRounds: opts.fix ? 2 : 0 });
    return { ok: true, issues: tag(result.issues), vision: !!render, ...(opts.fix ? { slides: result.slides, fixed: result.fixed } : {}) };
  } catch (err) {
    console.error("quality check failed", err);
    return { ok: false, message: "The AI check failed. The code checks still work: try again without AI." };
  }
}
