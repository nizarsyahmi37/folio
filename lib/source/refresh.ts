import os from "node:os";
import path from "node:path";
import { cacheLife, cacheTag } from "next/cache";
import { contentConfig } from "@/lib/content-config";
import { pullSource } from "./adapters";
import { contentDir, setContentDir } from "./root";
import { readSnapshotVersion, SNAPSHOT_DIR, snapshotVersion, writeSnapshot } from "./snapshot";

/** The tag on pulled content; `POST /api/revalidate` expires it. */
export const CONTENT_TAG = "folio-content";

type Pulled = { version: string; files?: Awaited<ReturnType<typeof pullSource>> };

const YEAR = 365 * 24 * 60 * 60;

async function pulled(): Promise<Pulled> {
  "use cache";
  cacheTag(CONTENT_TAG);
  const seconds = contentConfig.revalidate;
  if (seconds) cacheLife({ stale: Math.min(seconds, 300), revalidate: seconds, expire: YEAR });
  else cacheLife("max");
  // `next build` uses the snapshot `npm run sync:content` just wrote; only
  // a running server pulls again.
  if (process.env.NEXT_PHASE === "phase-production-build") {
    return { version: readSnapshotVersion(SNAPSHOT_DIR) ?? "build" };
  }
  const files = await pullSource(contentConfig.source);
  return { version: snapshotVersion(files), files };
}

let installed: string | null = null;

/**
 * For a source other than `fs` on a running server: makes sure this
 * server reads the content from the latest pull, at most `revalidate`
 * seconds old (lib/content-config.ts). Pages that call it are regenerated
 * when it changes. Does nothing for content/docs, in development and in a
 * static export.
 */
export async function freshContent(): Promise<void> {
  if (contentConfig.source.type === "fs" || process.env.NODE_ENV !== "production") return;
  let result: Pulled;
  try {
    result = await pulled();
  } catch (error) {
    // Keep serving the last content; the next request tries again.
    console.error("[folio] Could not pull the content source:", error);
    return;
  }
  installed ??= readSnapshotVersion(contentDir());
  if (!result.files || result.version === installed) return;
  // Each version gets its own folder, so pages rendering now keep theirs.
  const dir = path.join(os.tmpdir(), "folio-content", result.version);
  if (readSnapshotVersion(dir) !== result.version) writeSnapshot(dir, result.files, result.version);
  installed = result.version;
  setContentDir(dir);
}
