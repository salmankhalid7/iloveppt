import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { WaitlistForm } from "@/components/site/WaitlistForm";
import { SAMPLE_DECKS } from "@/slides/samples";
import { ScaledSlide } from "@/slides/ScaledSlide";
import { SlideView } from "@/slides/SlideView";

const SHOWCASE = [
  { deck: "board-update", slide: 3 },
  { deck: "pitch", slide: 2 },
  { deck: "launch-plan", slide: 6 },
].map(({ deck, slide }) => {
  const d = SAMPLE_DECKS.find((s) => s.slug === deck)!.deck;
  return { slide: d.slides[slide], family: d.styleFamily, key: `${deck}-${slide}` };
});

const PROMISES = [
  {
    title: "PowerPoint files that don't break",
    body: "Real text boxes, native charts you can edit, fonts mapped for any computer. Every export is checked against the editor pixel by pixel before it ships.",
  },
  {
    title: "Every number traced to your source",
    body: "Upload the memo or report. Each figure on a slide links to the sentence it came from, and anything we can't find is flagged before your client sees it.",
  },
  {
    title: "AI edits that touch only what you pick",
    body: "Select one sentence, one slide or the whole deck. You see the change as a diff and accept it or not. Locked text is never sent to the AI.",
  },
];

const STEPS = [
  { n: "1", title: "Add your document", body: "Paste text or upload a PDF or Word file." },
  { n: "2", title: "Get a real argument", body: "A story with one point per slide, written as full-sentence titles." },
  { n: "3", title: "Polish and export", body: "Edit in place, apply your brand, export to PowerPoint or PDF." },
];

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="flex flex-col">
        <section className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pb-16 pt-12 sm:px-6 sm:pt-20">
          <p className="text-sm font-medium text-zinc-500">Private beta</p>
          <h1 className="max-w-4xl text-4xl font-semibold leading-tight tracking-tight sm:text-6xl">
            AI decks that export to an editable PowerPoint that doesn&apos;t break.
          </h1>
          <p className="max-w-2xl text-lg text-zinc-600 dark:text-zinc-400">
            For consultants, agencies and founders who send decks to clients. Agency-quality layouts, every number traced back to your
            source, clear pricing, and we never train on your content.
          </p>
          <WaitlistForm />
          <p className="text-sm text-zinc-500">
            Already invited?{" "}
            <Link href="/dashboard" className="underline">
              Open your dashboard
            </Link>
          </p>
        </section>

        <section aria-label="Example slides" className="mx-auto grid w-full max-w-6xl gap-4 px-4 pb-20 sm:grid-cols-3 sm:px-6">
          {SHOWCASE.map((s) => (
            <div key={s.key} className="overflow-hidden rounded-lg shadow-sm ring-1 ring-black/10 dark:ring-white/10">
              <ScaledSlide>
                <SlideView slide={s.slide} family={s.family} />
              </ScaledSlide>
            </div>
          ))}
        </section>

        <section className="border-t border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-20 sm:grid-cols-3 sm:px-6">
            {PROMISES.map((p) => (
              <div key={p.title} className="flex flex-col gap-3">
                <h2 className="text-lg font-semibold">{p.title}</h2>
                <p className="text-zinc-600 dark:text-zinc-400">{p.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-20 sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight">How it works</h2>
          <ol className="grid gap-8 sm:grid-cols-3">
            {STEPS.map((s) => (
              <li key={s.n} className="flex flex-col gap-2">
                <span className="text-sm font-semibold text-zinc-500">{s.n}</span>
                <h3 className="font-semibold">{s.title}</h3>
                <p className="text-zinc-600 dark:text-zinc-400">{s.body}</p>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/demo" className="rounded-full px-5 py-2.5 text-sm ring-1 ring-zinc-300 hover:bg-zinc-50 dark:ring-zinc-700 dark:hover:bg-zinc-900">
              See sample decks
            </Link>
            <Link href="/pricing" className="text-sm underline-offset-4 hover:underline">
              Pricing: free to start, Pro $19/month
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
