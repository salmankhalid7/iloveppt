import { Suspense } from "react";
import Link from "next/link";
import { listOwnedBrandKits } from "@/lib/brandKits";
import { BrandKitEditor } from "./BrandKitEditor";
import { NewBrandKit } from "./NewBrandKit";

export default function BrandKitsPage() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <Link href="/dashboard" className="text-sm text-zinc-500 hover:underline">
        ← All decks
      </Link>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Brand kits</h1>
        <p className="text-sm text-zinc-500">Your colours, heading font and logo, applied on top of any style. Choose a kit on a deck&apos;s page.</p>
      </header>
      <Suspense fallback={<p className="text-zinc-500">Loading…</p>}>
        <Kits />
      </Suspense>
    </div>
  );
}

async function Kits() {
  const kits = await listOwnedBrandKits();
  return (
    <div className="flex flex-col gap-6">
      {kits.map((kit) => (
        <section key={`${kit.id}:${kit.updatedAt}`} aria-label={kit.name} className="flex flex-col gap-2">
          <h2 className="font-medium">{kit.name}</h2>
          <BrandKitEditor kit={kit} />
        </section>
      ))}
      <NewBrandKit first={kits.length === 0} />
    </div>
  );
}
