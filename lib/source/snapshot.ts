import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { PulledFile } from "./adapters/types";

// A pulled source is written to a folder and read like content/docs, so
// includes, images and every other feature work the same. Paths are built
// at runtime (turbopackIgnore); next.config.ts traces the folder.

/** Where `npm run sync:content` writes a source other than `fs`. */
export const SNAPSHOT_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), ".folio-cache/content");

/** Written next to the files: which pull they came from. */
export const SNAPSHOT_INFO = ".folio-snapshot.json";

const MAX_PATH = 512;

/**
 * Throws unless `file` is a plain relative path inside the docs: no `..`,
 * no absolute paths, no backslashes, no hidden files.
 */
export function checkSnapshotPath(file: string): string {
  const problem =
    !file || file.length > MAX_PATH ? "is empty or too long"
    : /[\\\0]/.test(file) ? "has a backslash or NUL"
    : file.startsWith("/") || /^[a-z]:/i.test(file) ? "is absolute"
    : file.split("/").some((part) => !part || part === "." || part === ".." || part.startsWith(".")) ? "has an empty, hidden or `..` segment"
    : null;
  if (problem) throw new Error(`Content source file ${JSON.stringify(file.slice(0, 80))} ${problem}`);
  return file;
}

/** Changes whenever a file is added, removed or changed. */
export function snapshotVersion(files: PulledFile[]): string {
  const hash = createHash("sha256");
  for (const file of [...files].sort((a, b) => (a.path < b.path ? -1 : 1))) {
    hash.update(`${file.path}\0${file.text ?? ""}\0${file.base64 ?? ""}\0`);
  }
  return hash.digest("hex").slice(0, 16);
}

/** The version a snapshot folder was written with, or `null`. */
export function readSnapshotVersion(dir: string): string | null {
  try {
    const info = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ path.join(dir, SNAPSHOT_INFO), "utf8"));
    return typeof info.version === "string" ? info.version : null;
  } catch {
    return null;
  }
}

/**
 * Replaces `dir` with the pulled files. Writes a sibling folder first and
 * swaps it in, so a failed pull leaves the last snapshot in place.
 */
export function writeSnapshot(dir: string, files: PulledFile[], version = snapshotVersion(files)): void {
  const seen = new Set<string>();
  for (const file of files) {
    checkSnapshotPath(file.path);
    const key = file.path.toLowerCase();
    if (seen.has(key)) throw new Error(`Content source has two files at ${file.path}`);
    seen.add(key);
  }
  const temp = `${dir}.tmp-${process.pid}-${Date.now()}`;
  fs.mkdirSync(/*turbopackIgnore: true*/ temp, { recursive: true });
  try {
    for (const file of files) {
      const target = path.join(/*turbopackIgnore: true*/ temp, file.path);
      fs.mkdirSync(/*turbopackIgnore: true*/ path.dirname(target), { recursive: true });
      fs.writeFileSync(
        /*turbopackIgnore: true*/ target,
        file.base64 !== undefined ? Buffer.from(file.base64, "base64") : (file.text ?? "")
      );
      const date = file.lastModified ? new Date(file.lastModified) : undefined;
      if (date && !Number.isNaN(date.getTime())) fs.utimesSync(/*turbopackIgnore: true*/ target, date, date);
    }
    fs.writeFileSync(
      /*turbopackIgnore: true*/ path.join(temp, SNAPSHOT_INFO),
      JSON.stringify({ version, files: files.length, pulledAt: new Date().toISOString() }, null, 2) + "\n"
    );
    const old = `${dir}.old-${process.pid}-${Date.now()}`;
    if (fs.existsSync(/*turbopackIgnore: true*/ dir)) fs.renameSync(/*turbopackIgnore: true*/ dir, old);
    fs.renameSync(/*turbopackIgnore: true*/ temp, dir);
    fs.rmSync(/*turbopackIgnore: true*/ old, { recursive: true, force: true });
  } catch (error) {
    fs.rmSync(/*turbopackIgnore: true*/ temp, { recursive: true, force: true });
    throw error;
  }
}
