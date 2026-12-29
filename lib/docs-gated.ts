import { getAuthProvider } from "@/lib/auth";
import { getGatedDoc, hasGatedDocs } from "@/lib/docs";
import { docsBase, i18n } from "@/lib/i18n";

// Drafts and pages with `access` are not part of the static docs. The proxy
// rewrites their URLs to /docs-gated (/fr/docs-gated for other languages),
// a route rendered per request that checks draft mode and the reader.

/** The gated route for a docs URL: `/docs/a` → `/docs-gated/a`. */
export function gatedHref(href: string, lang: string = i18n.defaultLanguage): string {
  const base = docsBase(lang);
  return href === base || href.startsWith(`${base}/`) ? `${base}-gated${href.slice(base.length)}` : href;
}

/** True when gated pages can be shown at all: sign-in is on, or draft mode can be. */
export function canServeGated(): boolean {
  return getAuthProvider() !== null || Boolean(process.env.FOLIO_PREVIEW_SECRET);
}

/** Where the proxy should rewrite a docs URL to, or `null` for public pages. */
export function gatedRewrite(pathname: string): string | null {
  if (!canServeGated()) return null;
  for (const lang of i18n.languages) {
    const base = docsBase(lang);
    if (pathname !== base && !pathname.startsWith(`${base}/`)) continue;
    let slug: string[];
    try {
      slug = pathname.slice(base.length).split("/").filter(Boolean).map(decodeURIComponent);
    } catch {
      return null;
    }
    try {
      if (getGatedDoc(slug, lang)) return gatedHref(pathname, lang);
    } catch {
      // The docs could not be read here; the page redirects instead.
    }
  }
  return null;
}

/** True when readers may see more than the public docs, so pages ask /api/viewer for their view. */
export function isPersonalized(lang: string = i18n.defaultLanguage): boolean {
  return canServeGated() && hasGatedDocs(lang);
}
