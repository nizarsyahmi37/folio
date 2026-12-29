import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// Compiled MDX, kept on disk between builds and dev restarts in
// .folio-cache/mdx (gitignored). An entry is found by a hash of the page's
// text, its path, the files it includes and the MDX pipeline itself (the
// plugins in lib/mdx and lib/api and the installed packages), so any
// change to one of those compiles the page again. Turn it off with
// FOLIO_MDX_CACHE=0; delete the folder to clear it. Images are not part of
// the key: after resizing one in place, delete the folder.

const CACHE_VERSION = "1";
// FOLIO_CACHE_DIR moves .folio-cache, e.g. to a folder a CI cache keeps.
const CACHE_DIR = path.join(
  /*turbopackIgnore: true*/ process.env.FOLIO_CACHE_DIR ? path.resolve(process.env.FOLIO_CACHE_DIR) : path.join(process.cwd(), ".folio-cache"),
  "mdx"
);
const PIPELINE_DIRS = ["lib/mdx", "lib/api"];

export function mdxCacheEnabled(): boolean {
  return process.env.FOLIO_MDX_CACHE !== "0" && !process.env.VITEST;
}

function sourceFiles(): string[] {
  const files: string[] = [];
  for (const dir of PIPELINE_DIRS) {
    const full = path.join(/*turbopackIgnore: true*/ process.cwd(), dir);
    let names: string[];
    try {
      names = fs.readdirSync(/*turbopackIgnore: true*/ full);
    } catch {
      continue;
    }
    for (const name of names.sort()) {
      if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) files.push(path.join(full, name));
    }
  }
  files.push(path.join(/*turbopackIgnore: true*/ process.cwd(), "package-lock.json"));
  return files;
}

let pipeline: { signature: string; hash: string } | undefined;

/** Changes when a plugin or a package changes. Re-read only when a file's size or time changed. */
function pipelineVersion(): string {
  const files = sourceFiles();
  const signature = files
    .map((file) => {
      try {
        const stat = fs.statSync(/*turbopackIgnore: true*/ file);
        return `${file}:${stat.size}:${stat.mtimeMs}`;
      } catch {
        return `${file}:-`;
      }
    })
    .join("|");
  if (pipeline?.signature === signature) return pipeline.hash;
  const hash = createHash("sha256").update(CACHE_VERSION).update(process.env.NODE_ENV ?? "");
  for (const file of files) {
    try {
      hash.update(path.basename(file)).update(fs.readFileSync(/*turbopackIgnore: true*/ file));
    } catch {
      hash.update(`${file}:missing`);
    }
  }
  pipeline = { signature, hash: hash.digest("hex") };
  return pipeline.hash;
}

/** The cache key of a page: its text, path, dependencies (by content) and the pipeline. */
export function mdxCacheKey(source: string, file: string | undefined, dependencies: string[]): string {
  const hash = createHash("sha256").update(pipelineVersion()).update("\0").update(file ?? "").update("\0").update(source);
  for (const dep of [...dependencies].sort()) {
    hash.update("\0").update(dep).update("\0");
    try {
      hash.update(fs.readFileSync(/*turbopackIgnore: true*/ dep));
    } catch {
      hash.update("missing");
    }
  }
  return hash.digest("hex");
}

const entryPath = (key: string) => path.join(CACHE_DIR, key.slice(0, 2), `${key}.json`);

export function readMdxCache<T>(key: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ entryPath(key), "utf8")) as T;
  } catch {
    return null;
  }
}

/** Saves an entry; a read-only file system (a serverless host) just skips it. */
export function writeMdxCache(key: string, value: unknown): void {
  const file = entryPath(key);
  const temp = `${file}.${process.pid}.tmp`;
  try {
    fs.mkdirSync(/*turbopackIgnore: true*/ path.dirname(file), { recursive: true });
    fs.writeFileSync(/*turbopackIgnore: true*/ temp, JSON.stringify(value));
    fs.renameSync(/*turbopackIgnore: true*/ temp, file);
  } catch {
    try {
      fs.rmSync(/*turbopackIgnore: true*/ temp, { force: true });
    } catch {
      // Nothing to clean up.
    }
  }
}
