import { notFound } from "next/navigation";
import { SAMPLE_DECKS } from "@/slides/samples";
import { PrintDeck } from "../../PrintDeck";

// Print target only, never navigated to in the app.
export const instant = false;

export function generateStaticParams() {
  return SAMPLE_DECKS.map(({ slug }) => ({ slug }));
}

export default async function PrintSampleDeck({ params }: PageProps<"/print/sample/[slug]">) {
  const { slug } = await params;
  const sample = SAMPLE_DECKS.find((d) => d.slug === slug);
  if (!sample) notFound();
  return <PrintDeck deck={sample.deck} />;
}
