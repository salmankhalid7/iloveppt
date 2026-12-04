import { notFound } from "next/navigation";
import { SlideView } from "@/slides/SlideView";
import { findTarget, GALLERY_TARGETS, paramsOf } from "../../../targets";

// Screenshot/export targets, never navigated to in the app: skip instant-navigation checks.
export const instant = false;

export function generateStaticParams() {
  return paramsOf(GALLERY_TARGETS, ["family", "index"]) as { family: string; index: string }[];
}

export default async function RenderGallerySlide({ params }: PageProps<"/render/gallery/[family]/[index]">) {
  const { family, index } = await params;
  const target = findTarget(`/render/gallery/${family}/${index}`);
  if (!target) notFound();
  return <SlideView slide={target.slide} family={target.family} />;
}
