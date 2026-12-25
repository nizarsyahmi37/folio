import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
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
  },
  // Used by MDX plugins at build time (TS to JS, AutoTypeTable, Twoslash);
  // loaded from node_modules rather than bundled.
  serverExternalPackages: ["typescript", "twoslash"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
