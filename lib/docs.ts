import path from "path";
import { docsBase, i18n, isMultilingual, usesLatinScript } from "@/lib/i18n";
import { ogImageHref } from "@/lib/seo";
import { FileSystemSource } from "@/lib/source/fs";
import { localizedSource } from "@/lib/source/i18n";
import { createLoader, type DocPage, type Loader, type NavPage } from "@/lib/source/loader";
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

const source = new FileSystemSource(path.join(process.cwd(), "content/docs"));

/** The docs in one language; with a single language, the folder as it is. */
function sourceFor(lang: string): ContentSource {
  if (i18n.languages.length === 1 && i18n.parser === "dot") return source;
  return localizedSource(source, {
    language: lang,
    defaultLanguage: i18n.defaultLanguage,
    languages: i18n.languages,
    parser: i18n.parser,
  });
}

// Production builds read the content once per language. In development the
// loader is rebuilt on every call so edits to MDX and meta.json show up on
// refresh.
const cached = new Map<string, Loader>();

/** The docs in `lang` (the default language when left out). */
export function getDocs(lang: string = i18n.defaultLanguage): Loader {
  const create = () => createLoader(sourceFor(lang), { baseUrl: docsBase(lang) });
  if (process.env.NODE_ENV !== "production") return create();
  let loader = cached.get(lang);
  if (!loader) cached.set(lang, (loader = create()));
  return loader;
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
