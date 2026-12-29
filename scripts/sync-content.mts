/**
 * Copies the docs from the content source in lib/content-config.ts into
 * .folio-cache/content, where the site reads them. `dev`, `build` and
 * `build:static` run it first; with the default `fs` source it does nothing.
 *
 *   npm run sync:content
 */
import { contentConfig } from "../lib/content-config";
import { pullSource } from "../lib/source/adapters";
import { SNAPSHOT_DIR, snapshotVersion, writeSnapshot } from "../lib/source/snapshot";

const { source } = contentConfig;
if (source.type === "fs") process.exit(0);

const started = Date.now();
try {
  const files = await pullSource(source, { log: (message) => console.log(`[sync:content] ${message}`) });
  const version = snapshotVersion(files);
  writeSnapshot(SNAPSHOT_DIR, files, version);
  console.log(`[sync:content] ${files.length} files from ${source.type} in ${Date.now() - started} ms (version ${version})`);
} catch (error) {
  console.error(`[sync:content] ${(error as Error).message}`);
  process.exit(1);
}
