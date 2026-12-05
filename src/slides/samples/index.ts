import type { DeckContent } from "../schema";
import { boardUpdateDeck } from "./boardUpdate";
import { consultingReportDeck } from "./consultingReport";
import { launchPlanDeck } from "./launchPlan";
import { pitchDeck } from "./pitch";
import { salesProposalDeck } from "./salesProposal";

export interface SampleDeck {
  slug: string;
  label: string;
  deck: DeckContent;
}

/**
 * Hand-written sample decks (fictional companies and figures). They show the
 * layouts working together, seed the /demo page and serve as fixtures for
 * visual, export and fidelity tests.
 */
export const SAMPLE_DECKS: SampleDeck[] = [
  { slug: "pitch", label: "Startup pitch", deck: pitchDeck },
  { slug: "consulting-report", label: "Consulting report", deck: consultingReportDeck },
  { slug: "sales-proposal", label: "Sales proposal", deck: salesProposalDeck },
  { slug: "board-update", label: "Board update", deck: boardUpdateDeck },
  { slug: "launch-plan", label: "Launch plan", deck: launchPlanDeck },
];
