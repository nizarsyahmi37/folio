#!/usr/bin/env node
// `npm run build:static`: `next build` with FOLIO_STATIC_EXPORT=1, which
// writes the whole site as plain files to out/ (see next.config.ts).
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

// Resolved like any import, so it is found when a workspace installs Next.js above the site.
const NEXT_BIN = createRequire(import.meta.url).resolve("next/dist/bin/next");

const result = spawnSync(process.execPath, [NEXT_BIN, "build"], {
  stdio: "inherit",
  env: { ...process.env, FOLIO_STATIC_EXPORT: "1" },
});
if (result.status === 0) {
  console.log("\n✓ Static site in out/. Serve it with any static host, e.g. `npx serve out`.");
}
process.exit(result.status ?? 1);
