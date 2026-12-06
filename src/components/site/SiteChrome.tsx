import { Suspense } from "react";
import Link from "next/link";
import { Show, SignInButton, SignUpButton, UserButton } from "@clerk/nextjs";

export function SiteHeader() {
  return (
    <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
      <Link href="/" className="text-lg font-semibold tracking-tight">
        iloveppt
      </Link>
      <nav className="flex items-center gap-4 text-sm">
        <Link href="/pricing" className="text-zinc-600 hover:underline dark:text-zinc-300">
          Pricing
        </Link>
        <Link href="/security" className="hidden text-zinc-600 hover:underline sm:inline dark:text-zinc-300">
          Security
        </Link>
        <Suspense fallback={<span className="h-9 w-20" />}>
          <Show when="signed-out">
            <SignInButton forceRedirectUrl="/dashboard" />
            <SignUpButton forceRedirectUrl="/dashboard">
              <button className="rounded-full bg-foreground px-4 py-2 text-background">Start free</button>
            </SignUpButton>
          </Show>
          <Show when="signed-in">
            <Link href="/dashboard" className="underline-offset-4 hover:underline">
              Dashboard
            </Link>
            <UserButton />
          </Show>
        </Suspense>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-zinc-200 dark:border-zinc-800">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-zinc-500 sm:px-6">
        <span>© {2026} iloveppt.app</span>
        <nav className="flex flex-wrap gap-4">
          <Link href="/pricing" className="hover:underline">
            Pricing
          </Link>
          <Link href="/security" className="hover:underline">
            Security
          </Link>
          <Link href="/privacy" className="hover:underline">
            Privacy
          </Link>
          <Link href="/terms" className="hover:underline">
            Terms
          </Link>
          <a href="mailto:hello@iloveppt.app" className="hover:underline">
            Contact
          </a>
        </nav>
      </div>
    </footer>
  );
}

/** Long-form text pages (privacy, terms, security). */
export function ProsePage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm text-zinc-500">Last updated {updated}</p>
        <div className="prose-page mt-8 flex flex-col gap-4 text-[15px] leading-relaxed text-zinc-700 dark:text-zinc-300 [&_h2]:mt-6 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-zinc-900 dark:[&_h2]:text-zinc-100 [&_li]:ml-5 [&_li]:list-disc">
          {children}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
