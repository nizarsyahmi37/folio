import { splitLanguage } from "@/lib/i18n";

/** Where the Markdown version of the docs is served from. */
export const MARKDOWN_ROUTE = "/llms.md";

const MARKDOWN_TYPES = new Set(["text/markdown", "text/x-markdown"]);
const HTML_TYPES = new Set(["text/html", "application/xhtml+xml"]);

/**
 * Whether an `Accept` header asks for Markdown over HTML: it names
 * `text/markdown` with a quality at least that of `text/html`. Browsers
 * never name `text/markdown`, so they keep getting HTML.
 */
export function prefersMarkdown(accept: string | null | undefined): boolean {
  if (!accept) return false;
  let markdown = 0;
  let html = 0;
  for (const part of accept.split(",")) {
    const [type, ...params] = part.trim().toLowerCase().split(";");
    const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
    const quality = q ? Number(q.slice(2)) : 1;
    if (!Number.isFinite(quality)) continue;
    if (MARKDOWN_TYPES.has(type.trim())) markdown = Math.max(markdown, quality);
    if (HTML_TYPES.has(type.trim())) html = Math.max(html, quality);
  }
  return markdown > 0 && markdown >= html;
}

/**
 * The internal path that serves a docs URL as Markdown, or `null` to serve
 * the page as usual. `/docs/x.md` always gets Markdown; `/docs/x` does
 * when the `Accept` header prefers it.
 */
export function markdownRewrite(pathname: string, accept: string | null | undefined): string | null {
  // Translations: `/fr/docs/x.md` → `/llms.md/fr/x`.
  const { lang, path } = splitLanguage(pathname);
  const route = path === pathname ? MARKDOWN_ROUTE : `${MARKDOWN_ROUTE}/${lang}`;
  if (path === "/docs.md") return route;
  const suffixed = /^\/docs\/(.+)\.md$/.exec(path);
  if (suffixed) return `${route}/${suffixed[1]}`;
  if ((path === "/docs" || path.startsWith("/docs/")) && prefersMarkdown(accept)) {
    return route + path.slice("/docs".length).replace(/\/$/, "");
  }
  return null;
}
