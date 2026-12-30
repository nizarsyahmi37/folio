import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getAllDocs, isFallback, type DocPage } from "@/lib/docs";
import { i18n } from "@/lib/i18n";
import { contentDir } from "@/lib/source/root";

// The editor's access to content/docs (`npm run edit`, components/editor).

export { editorEnabled } from "./enabled";

/** Short fingerprint of a file's text, to notice it changed on disk while it was open. */
export function fingerprint(source: string): string {
  return createHash("sha256").update(source).digest("hex").slice(0, 16);
}

/**
 * The file a path inside content/docs points at, or null when it isn't a
 * Markdown or MDX file there (`..`, absolute paths, other extensions).
 */
export function contentFile(relative: string): string | null {
  if (!relative || relative.includes("\0") || path.isAbsolute(relative) || /^[a-z]:/i.test(relative)) return null;
  const normalized = path.posix.normalize(relative.replaceAll("\\", "/"));
  if (normalized.startsWith("../") || normalized === ".." || !/\.mdx?$/.test(normalized)) return null;
  if (normalized.split("/").some((part) => part.startsWith("."))) return null;
  const root = path.resolve(contentDir());
  const file = path.resolve(root, normalized);
  return file.startsWith(root + path.sep) ? file : null;
}

export type EditablePage = { path: string; title: string; href: string; lang: string; draft: boolean };

/** Every page the editor can open, in reading order, each language's own files. */
export function editablePages(): EditablePage[] {
  const seen = new Set<string>();
  const pages: EditablePage[] = [];
  for (const lang of i18n.languages) {
    for (const doc of getAllDocs(lang).pages) {
      if (seen.has(doc.path) || (lang !== i18n.defaultLanguage && isFallback(doc, lang))) continue;
      seen.add(doc.path);
      pages.push({ path: doc.path, title: doc.frontmatter.title, href: doc.href, lang, draft: doc.frontmatter.draft === true });
    }
  }
  return pages;
}

/** The page a file is, in the language it is written in. */
export function pageForFile(relative: string): { doc: DocPage; lang: string } | null {
  for (const lang of i18n.languages) {
    const doc = getAllDocs(lang).pages.find((page) => page.path === relative);
    if (doc && (lang === i18n.defaultLanguage || !isFallback(doc, lang))) return { doc, lang };
  }
  return null;
}

export function readSource(relative: string): string | null {
  const file = contentFile(relative);
  if (!file || !fs.existsSync(file)) return null;
  return fs.readFileSync(file, "utf8");
}

export type SaveResult = { ok: true; fingerprint: string } | { ok: false; conflict: true; fingerprint: string } | { ok: false; error: string };

/**
 * Writes the file as given. `base` is the fingerprint the editor opened;
 * when the file changed on disk since, nothing is written (unless `force`).
 */
export function saveSource(relative: string, source: string, base: string | null, force = false): SaveResult {
  const file = contentFile(relative);
  if (!file) return { ok: false, error: "Not a page in content/docs." };
  const current = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  if (current === null) return { ok: false, error: "The file no longer exists." };
  if (!force && base !== fingerprint(current)) return { ok: false, conflict: true, fingerprint: fingerprint(current) };
  // Write next to it and rename, so a crash never leaves half a page.
  const temp = `${file}.${randomUUID()}.tmp`;
  fs.writeFileSync(temp, source, "utf8");
  fs.renameSync(temp, file);
  return { ok: true, fingerprint: fingerprint(source) };
}

/** Creates a page; fails when the file exists. */
export function createPage(relative: string, title: string): { ok: true } | { ok: false; error: string } {
  const file = contentFile(relative);
  if (!file) return { ok: false, error: "Use a path inside content/docs ending in .mdx, like guides/setup.mdx." };
  if (fs.existsSync(file)) return { ok: false, error: "A page with that path already exists." };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const name = title.trim() || "New page";
  fs.writeFileSync(file, `---\ntitle: ${JSON.stringify(name)}\n---\n\n# ${name}\n\nStart writing here.\n`, { flag: "wx" });
  return { ok: true };
}
