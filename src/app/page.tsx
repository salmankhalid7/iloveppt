import { Suspense } from "react";
import Link from "next/link";
import { Show, SignInButton, SignUpButton, UserButton } from "@clerk/nextjs";

// Placeholder home page. The real landing page is a Track A / Phase 6 task.
export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between px-6 py-4">
        <span className="text-lg font-semibold tracking-tight">iloveppt</span>
        <Suspense fallback={<nav className="h-9" />}>
          <AuthNav />
        </Suspense>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-6 px-6 py-24">
        <h1 className="text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
          AI decks that export to an editable PowerPoint that doesn&apos;t break.
        </h1>
        <p className="max-w-xl text-lg text-zinc-600 dark:text-zinc-400">
          Agency-quality slides, in your client&apos;s own template. Every number traced back to
          your source. Clear pricing, and we never train on your content.
        </p>
      </main>
    </div>
  );
}

function AuthNav() {
  return (
    <nav className="flex items-center gap-3 text-sm">
      <Show when="signed-out">
        <SignInButton forceRedirectUrl="/dashboard" />
        <SignUpButton forceRedirectUrl="/dashboard">
          <button className="rounded-full bg-foreground px-4 py-2 text-background">
            Get early access
          </button>
        </SignUpButton>
      </Show>
      <Show when="signed-in">
        <Link href="/dashboard" className="underline-offset-4 hover:underline">
          Dashboard
        </Link>
        <UserButton />
      </Show>
    </nav>
  );
}
