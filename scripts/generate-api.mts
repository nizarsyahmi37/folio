/**
 * Writes the API reference pages listed in lib/api/config.ts into
 * content/docs, and removes pages an earlier run wrote that are gone now.
 * Runs before `dev`, `build` and `build:static`.
 *
 *   npm run generate:api
 */
import fs from "node:fs";
import { apiConfig } from "../lib/api/config";
import { resolveSpecPath } from "../lib/api/document";
import { writeSources } from "../lib/api/generate";

// A listed file that is missing (say, the sample API after an upgrade that
// left content/ alone) is skipped with a note, so `dev` and `build` still run.
const sources = apiConfig.sources.filter((source) => {
  if (fs.existsSync(resolveSpecPath(source.file))) return true;
  console.warn(`! ${source.file} not found: skipped. Remove it from lib/api/config.ts if you don't need it.`);
  return false;
});

try {
  for (const { dir, written, removed } of writeSources(sources)) {
    const changes = [written && `${written} written`, removed && `${removed} removed`].filter(Boolean).join(", ");
    console.log(`✓ content/docs/${dir}: ${changes || "up to date"}`);
  }
} catch (error) {
  console.error(`✗ ${(error as Error).message}`);
  process.exit(1);
}
