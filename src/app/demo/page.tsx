import Link from "next/link";
import { SAMPLE_SLIDES } from "@/slides/fixtures";
import { SAMPLE_DECKS } from "@/slides/samples";
import { ScaledSlide } from "@/slides/ScaledSlide";
import { StyleFamilySchema } from "@/slides/schema";
import { SlideView } from "@/slides/SlideView";
import { STYLE_FAMILIES } from "@/slides/tokens";

export const metadata = { title: "Sample decks" };

// Public showcase: the three sample decks, then every layout in every style.
export default function DemoPage() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-16 px-4 py-10 sm:px-6">
      <header className="flex flex-col gap-2">
        <Link href="/" className="text-sm text-zinc-500 hover:underline">
          ← iloveppt
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">Sample decks</h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          Hand-written examples built from the iloveppt layout system. Companies and figures are fictional.
        </p>
      </header>

      {SAMPLE_DECKS.map(({ slug, label, deck }) => (
        <section key={slug} id={slug} className="flex flex-col gap-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl font-semibold">
              {label}: <span className="font-normal">{deck.title}</span>
            </h2>
            <span className="text-sm text-zinc-500">
              {deck.slides.length} slides · {STYLE_FAMILIES[deck.styleFamily].name}
            </span>
          </div>
          <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {deck.slides.map((slide, i) => (
              <li key={slide.id} className="flex flex-col gap-1">
                <ScaledSlide className="rounded-md shadow-sm ring-1 ring-black/10 dark:ring-white/10">
                  <SlideView slide={slide} family={deck.styleFamily} />
                </ScaledSlide>
                <span className="font-mono text-xs text-zinc-500">
                  {i + 1} · {slide.type}
                </span>
              </li>
            ))}
          </ol>
        </section>
      ))}

      <section className="flex flex-col gap-8 border-t border-zinc-200 pt-10 dark:border-zinc-800">
        <div className="flex flex-col gap-2">
          <h2 className="text-2xl font-semibold tracking-tight">Layout gallery</h2>
          <p className="text-zinc-600 dark:text-zinc-400">Every slide type in every style family.</p>
        </div>
        {StyleFamilySchema.options.map((family) => (
          <div key={family} className="flex flex-col gap-4">
            <h3 className="text-lg font-semibold">{STYLE_FAMILIES[family].name}</h3>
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
          </div>
        ))}
      </section>
    </div>
  );
}
