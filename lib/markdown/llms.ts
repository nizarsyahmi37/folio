import type { DocPage, NavItem, NavPage } from "@/lib/source/loader";
import { splitLanguage } from "@/lib/i18n";
import { isStaticExport } from "@/lib/static-export";
import { pageToMarkdown } from "./to-markdown";

/**
 * Where a page's Markdown is linked: `/docs` → `/docs.md`, `/docs/a/b` →
 * `/docs/a/b.md` (rewritten by the proxy). A static export has no proxy, so
 * there it is the file itself: `/llms.md/index.md`, `/llms.md/a/b.md`.
 * Translations keep their language: `/fr/docs/a` → `/fr/docs/a.md`, or
 * `/llms.md/fr/a.md`.
 */
export function markdownHref(href: string, staticExport = isStaticExport): string {
  if (!staticExport) return `${href}.md`;
  const { lang, path } = splitLanguage(href);
  const prefix = path === href ? "" : `${lang}/`;
  const rest = path.replace(/^\/docs\/?/, "");
  return `/llms.md/${prefix}${rest || "index"}.md`;
}

/** Slug segments for the Markdown route in a static export, ending in `.md`. */
export function markdownFileSlug(slug: string[]): string[] {
  if (slug.length === 0) return ["index.md"];
  return [...slug.slice(0, -1), `${slug[slug.length - 1]}.md`];
}

/** Undoes `markdownFileSlug`; other slugs are returned as they are. */
export function pageSlugFromMarkdown(slug: string[]): string[] {
  const last = slug[slug.length - 1];
  if (!last?.endsWith(".md")) return slug;
  const name = last.slice(0, -3);
  return name === "index" && slug.length === 1 ? [] : [...slug.slice(0, -1), name];
}

/** The site URL without a trailing slash. */
export function siteOrigin(url: string): string {
  return url.replace(/\/+$/, "");
}

/** Pages that agents may read: everything but drafts. */
export function publicPages(pages: DocPage[]): DocPage[] {
  return pages.filter((page) => !page.frontmatter.draft);
}

const rendered = new Map<string, Promise<string>>();

/**
 * A page as Markdown. Production builds render each page once; in
 * development every call renders again, so edits show up.
 */
export function getPageMarkdown(
  page: DocPage,
  baseUrl: string,
  { withUrl = false }: { withUrl?: boolean } = {}
): Promise<string> {
  const render = () =>
    pageToMarkdown(
      {
        title: page.frontmatter.title,
        description: page.frontmatter.description,
        content: page.content,
        filePath: page.filePath,
        url: withUrl ? baseUrl + page.href : undefined,
      },
      baseUrl
    );
  if (process.env.NODE_ENV !== "production") return render();
  const key = `${page.filePath}\0${baseUrl}\0${withUrl}`;
  let result = rendered.get(key);
  if (!result) {
    result = render();
    // A failed render is not kept, so the next request tries again.
    result.catch(() => rendered.delete(key));
    rendered.set(key, result);
  }
  return result;
}

type Site = { name: string; description: string; baseUrl: string };

function entry(title: string, href: string, description: string | undefined, site: Site) {
  const link = `[${title}](${site.baseUrl}${markdownHref(href)})`;
  return description ? `${link}: ${description}` : link;
}

/**
 * `llms.txt` (https://llmstxt.org): the site name and summary, then one
 * section per top-level folder listing its pages with links to their
 * Markdown. Hidden pages, drafts, separators and links are left out.
 */
export function buildLlmsTxt(tree: NavItem[], pages: DocPage[], site: Site): string {
  const byHref = new Map(publicPages(pages).map((page) => [page.href, page]));

  const line = (item: NavPage | { title: string; href?: string }, depth: number) => {
    const page = item.href ? byHref.get(item.href) : undefined;
    const indent = "  ".repeat(depth);
    if (!page) return `${indent}- ${item.title}`;
    return `${indent}- ${entry(page.frontmatter.title, page.href, page.frontmatter.description, site)}`;
  };

  const list = (items: NavItem[], depth: number): string[] =>
    items.flatMap((item) => {
      if (item.hidden) return [];
      if (item.type === "page") return byHref.has(item.href) ? [line(item, depth)] : [];
      if (item.type !== "folder") return [];
      const children = list(item.children, depth + 1);
      const own = item.href && byHref.has(item.href);
      if (!own && children.length === 0) return [];
      return [line(item, depth), ...children];
    });

  const loose: string[] = [];
  const sections: string[] = [];
  // The docs home (`/docs`) is not in the sidebar tree.
  const home = publicPages(pages).find((page) => page.slug.length === 0);
  if (home) loose.push(line({ title: home.frontmatter.title, href: home.href }, 0));
  for (const item of tree) {
    if (item.hidden) continue;
    if (item.type === "folder") {
      const own = item.href && byHref.has(item.href) ? [line(item, 0)] : [];
      const lines = [...own, ...list(item.children, 0)];
      if (lines.length) sections.push(`## ${item.title}\n\n${lines.join("\n")}`);
    } else if (item.type === "page" && byHref.has(item.href) && item.href !== home?.href) {
      loose.push(line(item, 0));
    }
  }
  if (loose.length) sections.unshift(`## Docs\n\n${loose.join("\n")}`);

  return [
    `# ${site.name}`,
    `> ${site.description}`,
    isStaticExport
      ? `Every page is also available as Markdown at the links below. All pages in one file: ${site.baseUrl}/llms-full.txt`
      : `Every page is also available as Markdown: add \`.md\` to its URL, or ask for \`text/markdown\` in the \`Accept\` header. All pages in one file: ${site.baseUrl}/llms-full.txt`,
    ...sections,
  ].join("\n\n") + "\n";
}

/** The docs home, pages in sidebar order, then the ones the sidebar does not list. */
export function readingOrder(flat: NavPage[], pages: DocPage[]): DocPage[] {
  const visible = publicPages(pages);
  const byHref = new Map(visible.map((page) => [page.href, page]));
  const home = visible.find((page) => page.slug.length === 0);
  const ordered = [...(home ? [home] : []), ...flat.flatMap((item) => (item.href === home?.href ? [] : byHref.get(item.href) ?? []))];
  const listed = new Set(ordered);
  return [...ordered, ...visible.filter((page) => !listed.has(page))];
}

/** `llms-full.txt`: every page's Markdown in reading order. */
export async function buildLlmsFull(pages: DocPage[], baseUrl: string): Promise<string> {
  const parts = await Promise.all(pages.map((page) => getPageMarkdown(page, baseUrl, { withUrl: true })));
  return parts.join("\n---\n\n");
}
