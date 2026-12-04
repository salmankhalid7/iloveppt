import type { Metadata } from "next";

// Bare 1920×1080 slide pages for screenshots, PNG previews and (Phase 3) PDF
// export. Never indexed; no app chrome.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function RenderLayout({ children }: LayoutProps<"/render">) {
  return <div style={{ width: 1920, height: 1080, overflow: "hidden" }}>{children}</div>;
}
