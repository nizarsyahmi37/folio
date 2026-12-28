import fs from "node:fs";
import path from "node:path";
import { resolveInclude } from "./remark-include";

const INCLUDE = /<include(?:\s[^>]*)?>([^<]+)<\/include>/g;
const TYPE_TABLE = /<AutoTypeTable\b[^>]*?\bpath=["']([^"']+)["']/g;
const API_FILE = /<(?:APIPage|AsyncAPIPage|GraphQLPage)\b[^>]*?\b(?:document|schema)=["']([^"']+)["']/g;

/**
 * The files a page reads besides itself (`<include>`, `<AutoTypeTable>`,
 * the API components),
 * found by a quick scan of the source and of included MDX files.
 */
export function findDependencies(source: string, page: string, seen = new Set<string>()): string[] {
  for (const [, spec] of source.matchAll(INCLUDE)) {
    const { file } = resolveInclude(spec.trim(), page);
    if (seen.has(file)) continue;
    seen.add(file);
    if (/\.mdx?$/.test(file)) {
      try {
        findDependencies(fs.readFileSync(file, "utf8"), file, seen);
      } catch {
        // The compile reports the missing file.
      }
    }
  }
  for (const [, spec] of source.matchAll(TYPE_TABLE)) {
    const base = spec.startsWith(".") ? path.dirname(page) : process.cwd();
    seen.add(path.resolve(base, spec));
  }
  // API descriptions behind generated reference pages; paths start at the project root.
  for (const [, spec] of source.matchAll(API_FILE)) seen.add(path.resolve(/*turbopackIgnore: true*/ process.cwd(), spec));
  return [...seen];
}

/** Changes whenever one of the files changes, so cached pages rebuild. */
export function fingerprint(files: string[]): string {
  return files
    .map((file) => {
      try {
        const stat = fs.statSync(file);
        return `${file}:${stat.mtimeMs}:${stat.size}`;
      } catch {
        return `${file}:missing`;
      }
    })
    .join("|");
}
