import type { NextConfig } from "next";

// `npm run build:static` sets FOLIO_STATIC_EXPORT=1 to write the site as plain
// files to out/ for any static host:
// - Routes, pages and the proxy named `*.server.ts(x)` are only built by
//   `next build`; `*.export.ts(x)` only by the static export.
// - Static exports don't support Cache Components yet, so they are off and
//   the two `"use cache"` modules are swapped for uncached `.static.ts`
//   versions. Every page renders once at build time either way.
const staticExport = process.env.FOLIO_STATIC_EXPORT === "1";

const nextConfig: NextConfig = {
  ...(staticExport
    ? {
        output: "export",
        images: { unoptimized: true },
        pageExtensions: ["tsx", "ts", "export.tsx", "export.ts"],
        cacheComponents: false,
        partialPrefetching: false,
      }
    : {
        pageExtensions: ["tsx", "ts", "server.tsx", "server.ts"],
        cacheComponents: true,
        partialPrefetching: true,
      }),
  // lib/docs.ts reads MDX at runtime with paths Turbopack can't trace
  // (marked turbopackIgnore), so ship the content with the docs routes.
  outputFileTracingIncludes: {
    "/docs/**/*": ["./content/docs/**/*"],
    "/docs-assets/**/*": ["./content/docs/**/*"],
    "/katex/**/*": ["./node_modules/katex/dist/**/*"],
    // Markdown for agents. The MCP server and Ask AI read pages per request.
    "/llms.md/**/*": ["./content/**/*"],
    "/llms.txt": ["./content/**/*"],
    "/llms-full.txt": ["./content/**/*"],
    "/api/mcp": ["./content/**/*"],
    "/api/ask": ["./content/**/*"],
    "/og/**/*": ["./content/**/*", "./node_modules/@fontsource/source-serif-4/files/*-latin-*-normal.woff"],
  },
  // Used by MDX plugins at build time (TS to JS, AutoTypeTable, Twoslash);
  // loaded from node_modules rather than bundled.
  serverExternalPackages: ["typescript", "twoslash"],
  turbopack: {
    ...(staticExport && {
      resolveAlias: {
        "@/lib/mdx/compile": "./lib/mdx/compile.static.ts",
        "@/components/docs/mdx/github-repo": "./components/docs/mdx/github-repo.static.ts",
      },
    }),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
