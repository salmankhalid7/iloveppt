import "server-only";
import { AiOutputError, AiRefusalError } from "@/ai/client";
import { EditScopeSchema, InstructionSchema, proposeScopedEdit, ScopedEditError, type EditProposal } from "@/ai/scopedEdit";
import { splitSentences } from "@/ai/sentences";
import { getOwnedDeck } from "@/lib/auth";
import { aiConfigured } from "@/lib/generation";
import { withinRateLimit } from "@/lib/rateLimit";
import { getOwnedSourceDoc } from "@/lib/sources";

export const EDITS_PER_HOUR = 60;

export type ProposeResult = { ok: true; proposal: EditProposal } | { ok: false; message: string };

/** Ask the AI for a scoped edit of one of the user's decks. Nothing is saved: the editor shows a diff. */
export async function proposeOwnedEdit(deckId: string, scopeInput: unknown, instructionInput: unknown): Promise<ProposeResult> {
  const scope = EditScopeSchema.safeParse(scopeInput);
  const instruction = InstructionSchema.safeParse(instructionInput);
  if (!scope.success) return { ok: false, message: "Select a field, a slide or the deck first." };
  if (!instruction.success) return { ok: false, message: instruction.error.issues[0].message };

  const deck = await getOwnedDeck(deckId);
  if (!deck) return { ok: false, message: "Deck not found." };
  if (deck.status !== "ready") return { ok: false, message: "This deck is still being generated." };
  if (!aiConfigured()) return { ok: false, message: "AI edits aren't set up on this server yet (no AI key)." };
  if (!(await withinRateLimit(deck.userId, "scoped_edit", EDITS_PER_HOUR, 60 * 60 * 1000))) {
    return { ok: false, message: `That's ${EDITS_PER_HOUR} AI edits in the last hour. Please wait a little.` };
  }

  const source = deck.sourceDocId ? await getOwnedSourceDoc(deck.sourceDocId) : null;
  try {
    const proposal = await proposeScopedEdit({
      userId: deck.userId,
      slides: deck.slides,
      scope: scope.data,
      instruction: instruction.data,
      sentences: source ? splitSentences(source.text) : null,
    });
    return { ok: true, proposal };
  } catch (err) {
    if (err instanceof ScopedEditError) return { ok: false, message: err.message };
    if (err instanceof AiRefusalError) return { ok: false, message: "The AI declined this edit. Try wording it differently." };
    if (err instanceof AiOutputError) return { ok: false, message: "The AI's answer broke the slide rules twice. Try a simpler instruction." };
    console.error("scoped edit failed", err);
    return { ok: false, message: "The AI edit failed. Please try again." };
  }
}
