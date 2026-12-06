import { Suspense } from "react";
import Link from "next/link";
import { listOwnedSourceDocs } from "@/lib/sources";
import { aiConfigured } from "@/lib/generation";
import { getOwnedAllowance, PLANS } from "@/lib/plans";
import { NewDeckForm } from "./NewDeckForm";

export const metadata = { title: "New deck" };

// The AI pipeline runs after this page's server action responds (see actions.ts).
export const maxDuration = 300;

export default function NewDeckPage({ searchParams }: PageProps<"/decks/new">) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6">
      <Link href="/dashboard" className="text-sm text-zinc-500 hover:underline">
        ← Dashboard
      </Link>
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">New deck</h1>
        <p className="text-zinc-600 dark:text-zinc-400">Turn one of your documents into a deck.</p>
      </header>
      <Suspense fallback={<p className="text-zinc-500">Loading…</p>}>
        <FormWithSources searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function FormWithSources({ searchParams }: { searchParams: PageProps<"/decks/new">["searchParams"] }) {
  const [sources, params, allowance] = await Promise.all([listOwnedSourceDocs(), searchParams, getOwnedAllowance()]);
  const source = typeof params.source === "string" ? params.source : undefined;

  if (sources.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-zinc-300 px-6 py-10 text-center text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
        First add a document to build from.{" "}
        <Link href="/sources" className="font-medium underline">
          Add a source document
        </Link>
      </p>
    );
  }

  return (
    <>
      {!aiConfigured() && (
        <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          AI generation isn&apos;t set up on this server yet (ANTHROPIC_API_KEY is missing). The form will explain if you submit.
        </p>
      )}
      <NewDeckForm
        sources={sources.map(({ id, filename, wordCount }) => ({ id, filename, wordCount }))}
        defaultSourceId={sources.some((s) => s.id === source) ? source : undefined}
        allowance={{ used: allowance.used, limit: allowance.limit, planName: PLANS[allowance.plan].name }}
      />
    </>
  );
}
