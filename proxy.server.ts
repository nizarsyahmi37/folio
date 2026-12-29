import { NextResponse, type NextRequest } from "next/server";
import { hasLanguageRoutes, i18n, LANGUAGE_COOKIE, preferredLanguage, prefixedLanguages, switchLanguage } from "@/lib/i18n";
import { gatedRewrite } from "@/lib/docs-gated";
import { markdownRewrite } from "@/lib/markdown/negotiate";

/**
 * Where an unprefixed docs URL should go for this reader, or `null` to
 * serve it: `/docs/a` → `/fr/docs/a` for a reader whose browser (or
 * language-switcher choice) prefers French. With `hideLocale: "never"`
 * every docs URL gets a prefix.
 */
function languageRedirect(request: NextRequest): string | null {
  if (!hasLanguageRoutes()) return null;
  const { pathname } = request.nextUrl;
  if (pathname !== "/docs" && !pathname.startsWith("/docs/")) return null;
  const lang = preferredLanguage(request.cookies.get(LANGUAGE_COOKIE)?.value, request.headers.get("accept-language"));
  if (!prefixedLanguages().includes(lang)) return null;
  if (lang === i18n.defaultLanguage && i18n.hideLocale !== "never") return null;
  return switchLanguage(pathname, lang);
}

/**
 * - Serves docs pages as Markdown to agents: `/docs/x.md`, or `/docs/x` with
 *   `Accept: text/markdown`. The Markdown is sent with `Vary: Accept`, so a
 *   cache never serves it to a browser.
 * - On multilingual sites, sends readers to the docs in their language.
 * - Serves drafts and pages with `access` set from /docs-gated, which checks
 *   draft mode and who is reading (lib/docs-gated.ts).
 */
export function proxy(request: NextRequest) {
  const target = markdownRewrite(request.nextUrl.pathname, request.headers.get("accept"));
  if (target) {
    const url = request.nextUrl.clone();
    url.pathname = target;
    return NextResponse.rewrite(url);
  }
  const redirect = languageRedirect(request);
  if (redirect) {
    const url = request.nextUrl.clone();
    url.pathname = redirect;
    const response = NextResponse.redirect(url);
    // The answer depends on the reader, so shared caches must not keep it.
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Vary", "Accept-Language, Cookie");
    return response;
  }
  const gated = gatedRewrite(request.nextUrl.pathname);
  if (gated) {
    const url = request.nextUrl.clone();
    url.pathname = gated;
    return NextResponse.rewrite(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/docs", "/docs/:path*", "/docs.md", "/:lang/docs", "/:lang/docs/:path*", "/:lang/docs.md"],
};
