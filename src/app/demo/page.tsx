import Link from "next/link";
import { SAMPLE_SLIDES } from "@/slides/fixtures";
import { ScaledSlide } from "@/slides/ScaledSlide";
import { StyleFamilySchema } from "@/slides/schema";
import { SlideView } from "@/slides/SlideView";
import { STYLE_FAMILIES } from "@/slides/tokens";

export const metadata = { title: "Layout gallery" };

// Public gallery of every slide type in every style family.
// Becomes the sample-deck showcase later in Phase 1.
export default function DemoPage() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-12 px-4 py-10 sm:px-6">
      <header className="flex flex-col gap-2">
        <Link href="/" className="text-sm text-zinc-500 hover:underline">
          ← iloveppt
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">Layout gallery</h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          Every slide type in every style family, rendered at 1920×1080 and scaled to fit.
        </p>
      </header>

      {StyleFamilySchema.options.map((family) => (
        <section key={family} className="flex flex-col gap-4">
          <h2 className="text-xl font-semibold">{STYLE_FAMILIES[family].name}</h2>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {SAMPLE_SLIDES.map((slide) => (
              <figure key={slide.id} className="flex flex-col gap-2">
                <ScaledSlide className="rounded-md shadow-sm ring-1 ring-black/10 dark:ring-white/10">
                  <SlideView slide={slide} family={family} />
                </ScaledSlide>
                <figcaption className="font-mono text-xs text-zinc-500">{slide.type}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
