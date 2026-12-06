"use client";

import { useState } from "react";
import { BrandKitEditor } from "./BrandKitEditor";

export function NewBrandKit({ first }: { first: boolean }) {
  const [open, setOpen] = useState(first);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="self-start rounded-full bg-foreground px-4 py-2 text-sm text-background">
        New brand kit
      </button>
    );
  }
  return <BrandKitEditor onDone={() => setOpen(false)} />;
}
