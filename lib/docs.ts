import { docsBase, i18n, isMultilingual, usesLatinScript } from "@/lib/i18n";
import { ogImageHref } from "@/lib/seo";
import { audienceKey, type Viewer } from "@/lib/source/access";
import { FileSystemSource } from "@/lib/source/fs";
import { localizedSource } from "@/lib/source/i18n";
import { createLoader, type DocPage, type Loader, type NavPage } from "@/lib/source/loader";
import { contentDir, onContentDirChange } from "@/lib/source/root";
import type { ContentSource } from "@/lib/source/types";

export type { DocFrontmatter } from "@/lib/source/schema";
export type {
  Breadcrumb,
  DocPage,
  NavFolder,
  NavItem,
  NavLink,
  NavPage,
  NavSeparator,
} from "@/lib/source/loader";
export type { DocHeading } from "@/lib/mdx/remark-headings";

let source = new FileSystemSource(contentDir());

/** The docs in one language; with a single language, the folder as it is. */
function sourceFor(lang: string): ContentSource {
  if (source.root !== contentDir()) source = new FileSystemSource(contentDir());
  if (i18n.languages.length === 1 && i18n.parser === "dot") return source;
  return localizedSource(source, {
    language: lang,
    defaultLanguage: i18n.defaultLanguage,
    languages: i18n.languages,
    parser: i18n.parser,
  });
}

// Production builds read the content once per language and view. In
// development the loader is rebuilt on every call so edits to MDX and
// meta.json show up on refresh.
const cached = new Map<string, Loader>();
const MAX_VIEWS = 64;
onContentDirChange(() => cached.clear());

/** Drafts are shown in development, and elsewhere only in draft mode. */
const showDrafts = () => process.env.NODE_ENV !== "production";

type View = { viewer?: Viewer; drafts: boolean };

function loaderFor(lang: string, view: View): Loader {
  const create = () =>
    createLoader(sourceFor(lang), {
      baseUrl: docsBase(lang),
      drafts: view.drafts,
      ...("viewer" in view ? { viewer: view.viewer } : {}),
    });
  if (process.env.NODE_ENV !== "production") return create();
  const key = `${lang}|${view.drafts}|${"viewer" in view ? audienceKey(view.viewer ?? null) : "all"}`;
  let loader = cached.get(key);
  if (!loader) {
    // Each set of roles gets a view; keep the number bounded.
    if (cached.size >= MAX_VIEWS) cached.delete(cached.keys().next().value!);
    cached.set(key, (loader = create()));
  }
  return loader;
}

/**
 * The public docs in `lang` (the default language when left out): what a
 * signed-out reader may see. Everything that is built once for everyone
 * (static pages, search, llms.txt, the MCP server, feeds) reads this.
 */
export function getDocs(lang: string = i18n.defaultLanguage): Loader {
  return loaderFor(lang, { viewer: null, drafts: showDrafts() });
}

/** The docs as `viewer` sees them; `drafts` adds draft pages (draft mode). */
export function getDocsFor(viewer: Viewer, lang: string = i18n.defaultLanguage, drafts = showDrafts()): Loader {
  return loaderFor(lang, { viewer, drafts });
}

/** Every page, whoever may read it, drafts included: for link checks and access checks. */
export function getAllDocs(lang: string = i18n.defaultLanguage): Loader {
  return loaderFor(lang, { drafts: true });
}

/**
 * A page that is not public: a draft, or one with `access` set. `null`
 * when the page is public or does not exist.
 */
export function getGatedDoc(slug: string[], lang: string = i18n.defaultLanguage) {
  if (getDocs(lang).getPage(slug)) return null;
  const doc = getAllDocs(lang).getPage(slug);
  if (!doc) return null;
  return { doc, draft: doc.frontmatter.draft === true, access: doc.access };
}

/** True when some page is not public, so the site needs per-reader views. */
export function hasGatedDocs(lang: string = i18n.defaultLanguage): boolean {
  return getAllDocs(lang).pages.length !== getDocs(lang).pages.length;
}

export function getDocsNavTree(lang?: string) {
  return getDocs(lang).tree;
}

export function getFlattenedNav(lang?: string): NavPage[] {
  return getDocs(lang).flat;
}

export function getAllDocSlugs(lang?: string): { slug: string[] }[] {
  return getDocs(lang).pages.map((page) => ({ slug: page.slug }));
}

export function getDocBySlug(slug: string[], lang?: string) {
  return getDocs(lang).getPage(slug);
}

export function getAdjacentDocs(slug: string[], lang?: string) {
  return getDocs(lang).getAdjacent(slug);
}

export function getBreadcrumbs(slug: string[], lang?: string) {
  return getDocs(lang).getBreadcrumbs(slug);
}

/** True when `doc` is shown in `lang` without a translation of its own. */
export function isFallback(doc: { language?: string }, lang: string): boolean {
  return doc.language !== undefined && doc.language !== lang;
}

/**
 * The page in every language that has its own translation, for `hreflang`
 * links: `{ en: "/docs/a", fr: "/fr/docs/a" }`. Empty with one language.
 */
export function getAlternates(slug: string[]): Record<string, string> {
  if (!isMultilingual()) return {};
  const languages: Record<string, string> = {};
  for (const lang of i18n.languages) {
    const page = getDocBySlug(slug, lang);
    if (page && !isFallback(page, lang)) languages[lang] = page.href;
  }
  return languages;
}

/**
 * The page's social image when the generated one would not do: untranslated
 * pages and languages the image fonts can't draw (Arabic, Chinese, …) use
 * the original page's. `undefined` means the page's own generated image.
 */
export function docSocialImage(doc: DocPage, lang: string): string | undefined {
  if (doc.frontmatter.image) return doc.frontmatter.image;
  if (!isMultilingual() || (!isFallback(doc, lang) && usesLatinScript(lang))) return undefined;
  const original = getDocBySlug(doc.slug, i18n.defaultLanguage);
  return original && !isFallback(original, i18n.defaultLanguage) ? ogImageHref(original.href) : ogImageHref("/");
}

/** True when the page gets its own generated social image (see `docSocialImage`). */
export function hasOwnSocialImage(doc: DocPage, lang: string): boolean {
  return docSocialImage(doc, lang) === undefined;
}
