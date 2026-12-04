import { Suspense } from "react";
import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { ConfirmDeleteButton } from "@/components/ConfirmDeleteButton";
import { listOwnedSourceDocs } from "@/lib/sources";
import { deleteSource } from "./actions";
import { AddSourceForm } from "./AddSourceForm";

export const metadata = { title: "Source documents" };

const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });
const KIND_LABEL: Record<string, string> = { pdf: "PDF", docx: "Word", text: "Text file", paste: "Pasted" };

export default function SourcesPage() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6">
      <header className="flex items-center justify-between gap-4">
        <Link href="/dashboard" className="text-sm text-zinc-500 hover:underline">
          ← Dashboard
        </Link>
        <UserButton />
      </header>

      <section className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Source documents</h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          Decks are built from these. Every number on a slide will link back to the sentence it came from.
        </p>
        <AddSourceForm />
      </section>

      <Suspense fallback={<p className="text-zinc-500">Loading documents…</p>}>
        <SourceList />
      </Suspense>
    </div>
  );
}

async function SourceList() {
  const docs = await listOwnedSourceDocs();
  if (docs.length === 0) {
    return <p className="text-zinc-500">No documents yet.</p>;
  }
  return (
    <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
      {docs.map((doc) => (
        <li key={doc.id} className="flex flex-col gap-1 py-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 flex-col">
              <span className="truncate font-medium">{doc.filename}</span>
              <span className="text-sm text-zinc-500">
                {KIND_LABEL[doc.kind] ?? doc.kind} · {doc.wordCount.toLocaleString("en-US")} words · added{" "}
                {dateFormat.format(doc.createdAt)}
              </span>
            </div>
            <ConfirmDeleteButton id={doc.id} name={doc.filename} action={deleteSource} />
          </div>
          <p className="line-clamp-2 text-sm text-zinc-600 dark:text-zinc-400">{doc.preview}</p>
        </li>
      ))}
    </ul>
  );
}
