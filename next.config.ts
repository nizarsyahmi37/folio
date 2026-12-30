import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { hasLanguageRoutes, validateI18n } from "./lib/i18n";

// `npm run build:static` sets FOLIO_STATIC_EXPORT=1 to write the site as plain
// files to out/ for any static host:
// - Routes, pages and the proxy named `*.server.ts(x)` are only built by
//   `next build`; `*.export.ts(x)` only by the static export.
// - Static exports don't support Cache Components yet, so they are off and
//   the `"use cache"` modules are swapped for uncached `.static.ts`
//   versions. Every page renders once at build time either way.
const staticExport = process.env.FOLIO_STATIC_EXPORT === "1";

// Translated docs live in app/[lang]. Their files are named `*.i18n.tsx`
// and only built when lib/i18n.ts serves a language under a prefix, so a
// single-language site has no /[lang] route at all.
validateI18n();
const i18nExtensions = (...exts: string[]) => (hasLanguageRoutes() ? exts.map((ext) => `i18n.${ext}`) : []);

// The editor's pages and API are named `*.edit.ts(x)` and only exist under
// `npm run edit`: a development server, listening on this computer only.
// No other build contains them.
const editorExtensions = (phase: string) =>
  phase === PHASE_DEVELOPMENT_SERVER && process.env.FOLIO_EDITOR === "1" ? ["edit.tsx", "edit.ts"] : [];

const config = (phase: string): NextConfig => ({
  ...(staticExport
    ? {
        output: "export",
        images: { unoptimized: true },
        pageExtensions: ["tsx", "ts", "export.tsx", "export.ts", ...i18nExtensions("tsx", "ts", "export.tsx", "export.ts")],
        cacheComponents: false,
        partialPrefetching: false,
      }
    : {
        pageExtensions: [
          "tsx",
          "ts",
          "server.tsx",
          "server.ts",
          ...i18nExtensions("tsx", "ts", "server.tsx", "server.ts"),
          ...editorExtensions(phase),
        ],
        cacheComponents: true,
        partialPrefetching: true,
      }),
  // lib/docs.ts reads MDX at runtime with paths Turbopack can't trace
  // (marked turbopackIgnore), so ship the content with the docs routes.
  // .folio-cache/content is the snapshot of a content source other than
  // content/docs (lib/content-config.ts).
  outputFileTracingIncludes: {
    "/docs/**/*": ["./content/docs/**/*", "./content/api/**/*", "./.folio-cache/content/**/*"],
    "/*/docs/**/*": ["./content/docs/**/*", "./content/api/**/*", "./.folio-cache/content/**/*"],
    "/docs-gated/**/*": ["./content/docs/**/*", "./content/api/**/*", "./.folio-cache/content/**/*"],
    "/*/docs-gated/**/*": ["./content/docs/**/*", "./content/api/**/*", "./.folio-cache/content/**/*"],
    "/api/search-index/*": ["./content/docs/**/*", "./.folio-cache/content/**/*"],
    "/api/viewer": ["./content/docs/**/*", "./.folio-cache/content/**/*"],
    "/docs-nav/*": ["./content/docs/**/*", "./.folio-cache/content/**/*"],
    "/docs-assets/**/*": ["./content/docs/**/*", "./.folio-cache/content/**/*"],
    "/katex/**/*": ["./node_modules/katex/dist/**/*"],
    // Markdown for agents. The MCP server and Ask AI read pages per request.
    "/llms.md/**/*": ["./content/**/*", "./.folio-cache/content/**/*"],
    "/llms.txt": ["./content/**/*", "./.folio-cache/content/**/*"],
    "/llms-full.txt": ["./content/**/*", "./.folio-cache/content/**/*"],
    "/api/mcp": ["./content/**/*", "./.folio-cache/content/**/*"],
    "/api/ask": ["./content/**/*", "./.folio-cache/content/**/*"],
    // The API playground proxy reads the API descriptions for allowed hosts.
    "/api/proxy": ["./content/api/**/*"],
    // The shadcn registry serves component sources (registry.json).
    "/r/*": ["./registry.json", "./components/**/*.tsx", "./lib/**/*.ts", "./app/globals.css"],
    "/og/**/*": ["./content/**/*", "./.folio-cache/content/**/*", "./node_modules/@fontsource/source-serif-4/files/*-latin-*-normal.woff"],
  },
  // 404 page for unmatched URLs: there is no top-level root layout to
  // render app/not-found.tsx in (see app/global-not-found.tsx).
  experimental: { globalNotFound: true },
  // Used by MDX plugins at build time (TS to JS, AutoTypeTable, Twoslash);
  // loaded from node_modules rather than bundled.
  serverExternalPackages: ["typescript", "twoslash"],
  turbopack: {
    ...(staticExport && {
      resolveAlias: {
        "@/lib/mdx/compile": "./lib/mdx/compile.static.ts",
        "@/lib/source/refresh": "./lib/source/refresh.static.ts",
        "@/lib/og/image": "./lib/og/image.static.ts",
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
});

export default config;
