import type { Metadata } from "next";

// Print pages for PDF export (src/export/pdf.ts). Never indexed; no app chrome.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function PrintLayout({ children }: LayoutProps<"/print">) {
  return (
    <>
      {/* One 1920×1080 page per slide, edge to edge. */}
      <style>{`@page { size: 1920px 1080px; margin: 0 } html, body { margin: 0; padding: 0 }`}</style>
      <div>{children}</div>
    </>
  );
}
