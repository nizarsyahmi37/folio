import fs from "node:fs";
import path from "node:path";
import { splitFrontmatter } from "@/lib/frontmatter";
import type { z } from "zod";
import { parseWith } from "./schema";

export type Entry<T> = {
  /** File name without the extension; the URL segment. */
  slug: string;
  /** Absolute path of the file. */
  filePath: string;
  frontmatter: T;
  content: string;
};

/**
 * Reads every `.md` / `.mdx` file directly in `dir` (no subfolders) and
 * validates its frontmatter. A missing folder is an empty collection.
 */
export function readCollection<S extends z.ZodType>(dir: string, schema: S): Entry<z.output<S>>[] {
  let names: string[];
  try {
    names = fs.readdirSync(/*turbopackIgnore: true*/ dir);
  } catch {
    return [];
  }
  const entries: Entry<z.output<S>>[] = [];
  for (const name of names) {
    if (!/\.mdx?$/.test(name)) continue;
    const filePath = path.join(/*turbopackIgnore: true*/ dir, name);
    const { data, content } = splitFrontmatter(fs.readFileSync(/*turbopackIgnore: true*/ filePath, "utf8"), filePath);
    entries.push({
      slug: name.replace(/\.mdx?$/, ""),
      filePath,
      frontmatter: parseWith(schema, data, filePath),
      content,
    });
  }
  return entries;
}

/** Caches a collection in production; development reads it again on every call. */
export function cachedCollection<T>(read: () => T): () => T {
  let cached: T | undefined;
  return () => {
    if (process.env.NODE_ENV !== "production") return read();
    return (cached ??= read());
  };
}
