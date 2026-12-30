import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { BLOG_DIR } from "@/lib/blog";
import { CHANGELOG_DIR } from "@/lib/changelog";
import { getAllDocs, isFallback, type DocPage } from "@/lib/docs";
import { splitFrontmatter } from "@/lib/frontmatter";
import { i18n } from "@/lib/i18n";
import { IMAGE_EXTENSIONS } from "@/lib/mdx/remark-image";
import { contentDir } from "@/lib/source/root";
import { COLLECTIONS, type Collection } from "./collections";

// The editor's access to the content folders (`npm run edit`,
// components/editor). Its paths start with the collection:
// `docs/guides/setup.mdx`, `blog/hello.mdx`, `changelog/1-0-0.mdx`.

export { editorEnabled } from "./enabled";

export { COLLECTIONS, type Collection } from "./collections";

/** The folder a collection's files are in. */
export function collectionDir(collection: Collection): string {
  return collection === "docs" ? contentDir() : collection === "blog" ? BLOG_DIR : CHANGELOG_DIR;
}

/** Short fingerprint of a file's text, to notice it changed on disk while it was open. */
export function fingerprint(source: string): string {
  return createHash("sha256").update(source).digest("hex").slice(0, 16);
}

/** `docs/guides/setup.mdx` → the docs collection and `guides/setup.mdx`. */
export function splitEditPath(editPath: string): { collection: Collection; relative: string } | null {
  const slash = editPath.indexOf("/");
  const head = editPath.slice(0, slash);
  if (slash < 1 || !COLLECTIONS.some((c) => c.name === head)) return null;
  return { collection: head as Collection, relative: editPath.slice(slash + 1) };
}

/**
 * The file an editor path points at, or null when it isn't a Markdown or
 * MDX file in that collection's folder (`..`, absolute paths, other
 * extensions; for blog posts and changelog entries, subfolders).
 */
export function contentFile(editPath: string): string | null {
  const parts = splitEditPath(editPath);
  if (!parts) return null;
  const { collection, relative } = parts;
  if (!relative || relative.includes("\0") || path.isAbsolute(relative) || /^[a-z]:/i.test(relative)) return null;
  const normalized = path.posix.normalize(relative.replaceAll("\\", "/"));
  if (normalized.startsWith("../") || normalized === ".." || !/\.mdx?$/.test(normalized)) return null;
  if (normalized.split("/").some((part) => part.startsWith("."))) return null;
  // Blog posts and changelog entries are read from the folder itself, not subfolders.
  if (collection !== "docs" && normalized.includes("/")) return null;
  const root = path.resolve(collectionDir(collection));
  const file = path.resolve(root, normalized);
  return file.startsWith(root + path.sep) ? file : null;
}

export type EditablePage = { path: string; title: string; href: string; lang: string; draft: boolean; collection: Collection };

/** Every docs page the editor can open, in reading order, each language's own files. */
function docsPages(): EditablePage[] {
  const seen = new Set<string>();
  const pages: EditablePage[] = [];
  for (const lang of i18n.languages) {
    for (const doc of getAllDocs(lang).pages) {
      if (seen.has(doc.path) || (lang !== i18n.defaultLanguage && isFallback(doc, lang))) continue;
      seen.add(doc.path);
      pages.push({ path: `docs/${doc.path}`, title: doc.frontmatter.title, href: doc.href, lang, draft: doc.frontmatter.draft === true, collection: "docs" });
    }
  }
  return pages;
}

function hrefOf(collection: "blog" | "changelog", slug: string): string {
  return collection === "blog" ? `/blog/${slug}` : `/changelog#${slug}`;
}

/**
 * Posts or changelog entries, newest first. Read leniently: a file whose
 * frontmatter the site would refuse is still listed, so it can be fixed here.
 */
function collectionPages(collection: "blog" | "changelog"): EditablePage[] {
  let names: string[];
  try {
    names = fs.readdirSync(collectionDir(collection));
  } catch {
    return [];
  }
  const pages: { page: EditablePage; date: string }[] = [];
  for (const name of names) {
    if (!/\.mdx?$/.test(name) || name.startsWith(".")) continue;
    const slug = name.replace(/\.mdx?$/, "");
    let data: Record<string, unknown> = {};
    try {
      data = splitFrontmatter(fs.readFileSync(path.join(collectionDir(collection), name), "utf8"), name).data;
    } catch {
      // Listed by its file name until the frontmatter is fixed.
    }
    const date = data.date instanceof Date ? data.date.toISOString() : String(data.date ?? "");
    pages.push({
      page: {
        path: `${collection}/${name}`,
        title: typeof data.title === "string" && data.title ? data.title : slug,
        href: hrefOf(collection, slug),
        lang: typeof data.lang === "string" ? data.lang : i18n.defaultLanguage,
        draft: data.draft === true,
        collection,
      },
      date,
    });
  }
  return pages.sort((a, b) => b.date.localeCompare(a.date) || a.page.path.localeCompare(b.page.path)).map(({ page }) => page);
}

/** Every page the editor can open: docs in reading order, then blog posts and changelog entries. */
export function editablePages(): EditablePage[] {
  return [...docsPages(), ...collectionPages("blog"), ...collectionPages("changelog")];
}

export type EditTarget =
  | { collection: "docs"; file: string; href: string; doc: DocPage; lang: string }
  | { collection: "blog" | "changelog"; file: string; href: string; slug: string };

/** What an editor path is: a docs page in the language it is written in, a post or an entry. */
export function editTarget(editPath: string): EditTarget | null {
  const parts = splitEditPath(editPath);
  const file = contentFile(editPath);
  if (!parts || !file || !fs.existsSync(file)) return null;
  if (parts.collection !== "docs") {
    const slug = path.basename(file).replace(/\.mdx?$/, "");
    return { collection: parts.collection, file, href: hrefOf(parts.collection, slug), slug };
  }
  for (const lang of i18n.languages) {
    const doc = getAllDocs(lang).pages.find((page) => page.path === parts.relative);
    if (doc && (lang === i18n.defaultLanguage || !isFallback(doc, lang))) return { collection: "docs", file, href: doc.href, doc, lang };
  }
  return null;
}

export function readSource(editPath: string): string | null {
  const file = contentFile(editPath);
  if (!file || !fs.existsSync(file)) return null;
  return fs.readFileSync(file, "utf8");
}

export type SaveResult = { ok: true; fingerprint: string } | { ok: false; conflict: true; fingerprint: string } | { ok: false; error: string };

/**
 * Writes the file as given. `base` is the fingerprint the editor opened;
 * when the file changed on disk since, nothing is written (unless `force`).
 */
export function saveSource(editPath: string, source: string, base: string | null, force = false): SaveResult {
  const file = contentFile(editPath);
  if (!file) return { ok: false, error: "Not a page the editor can write." };
  const current = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  if (current === null) return { ok: false, error: "The file no longer exists." };
  if (!force && base !== fingerprint(current)) return { ok: false, conflict: true, fingerprint: fingerprint(current) };
  // Write next to it and rename, so a crash never leaves half a page.
  const temp = `${file}.${randomUUID()}.tmp`;
  fs.writeFileSync(temp, source, "utf8");
  fs.renameSync(temp, file);
  return { ok: true, fingerprint: fingerprint(source) };
}

/** The text a new file starts with. Posts and entries show their title themselves and need a date. */
export function newPageSource(collection: Collection, title: string, today = new Date()): string {
  const name = title.trim() || (collection === "docs" ? "New page" : collection === "blog" ? "New post" : "New entry");
  if (collection === "docs") return `---\ntitle: ${JSON.stringify(name)}\n---\n\n# ${name}\n\nStart writing here.\n`;
  // The writer's own date, not UTC's.
  const date = [today.getFullYear(), today.getMonth() + 1, today.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  return `---\ntitle: ${JSON.stringify(name)}\ndate: ${date}\n---\n\nStart writing here.\n`;
}

/** Creates a page, post or entry; fails when the file exists. */
export function createPage(editPath: string, title: string): { ok: true } | { ok: false; error: string } {
  const parts = splitEditPath(editPath);
  const file = contentFile(editPath);
  if (!parts || !file) {
    return {
      ok: false,
      error:
        parts && parts.collection !== "docs"
          ? `Use a file name ending in .mdx, like ${COLLECTIONS.find((c) => c.name === parts.collection)!.placeholder}; posts and entries can't be in subfolders.`
          : "Use a path inside content/docs ending in .mdx, like guides/setup.mdx.",
    };
  }
  if (fs.existsSync(file)) return { ok: false, error: "A file with that name already exists." };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, newPageSource(parts.collection, title), { flag: "wx" });
  return { ok: true };
}

const MAX_IMAGES = 500;

/**
 * The images in the page's content folder, as the page would link them
 * (`./diagram.png`, `../images/logo.svg`): pages can only use images from
 * their own folder (lib/mdx/remark-image.ts).
 */
export function listImages(editPath: string): string[] {
  const parts = splitEditPath(editPath);
  const file = contentFile(editPath);
  if (!parts || !file) return [];
  const root = path.resolve(collectionDir(parts.collection));
  const found: string[] = [];
  const walk = (dir: string) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (found.length >= MAX_IMAGES || entry.name.startsWith(".") || entry.name === "node_modules") continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) found.push(full);
    }
  };
  walk(root);
  return found.map((image) => {
    const relative = path.relative(path.dirname(file), image).split(path.sep).join("/");
    return encodeURI(relative.startsWith("../") ? relative : `./${relative}`);
  });
}
