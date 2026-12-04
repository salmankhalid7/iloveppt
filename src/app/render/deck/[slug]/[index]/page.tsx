import { notFound } from "next/navigation";
import { SlideView } from "@/slides/SlideView";
import { DECK_TARGETS, findTarget, paramsOf } from "../../../targets";

// Screenshot/export targets, never navigated to in the app: skip instant-navigation checks.
export const instant = false;

export function generateStaticParams() {
  return paramsOf(DECK_TARGETS, ["slug", "index"]) as { slug: string; index: string }[];
}

export default async function RenderDeckSlide({ params }: PageProps<"/render/deck/[slug]/[index]">) {
  const { slug, index } = await params;
  const target = findTarget(`/render/deck/${slug}/${index}`);
  if (!target) notFound();
  return <SlideView slide={target.slide} family={target.family} />;
}
