import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // fontkit's dependency unicode-properties loads data via import.meta.url,
  // which breaks when bundled; load it from node_modules at runtime instead.
  serverExternalPackages: ["fontkit", "pg-boss", "playwright", "playwright-core"],
  // Text-fit measurement (src/slides/measure.ts) reads these font files at
  // runtime; make sure serverless bundles include them.
  outputFileTracingIncludes: {
    "/**": [
      "./node_modules/@fontsource/inter/files/inter-latin-{400,600,700}-normal.woff2",
      "./node_modules/@fontsource/playfair-display/files/playfair-display-latin-{600,700}-normal.woff2",
    ],
  },
  experimental: {
    // Source document uploads: 4 MB files + multipart overhead (Vercel caps bodies at 4.5 MB).
    serverActions: { bodySizeLimit: "4.5mb" },
  },
  partialPrefetching: true,
  turbopack: {
    root: import.meta.dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
