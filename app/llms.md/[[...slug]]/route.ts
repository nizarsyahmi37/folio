import { getAllDocSlugs, getDocBySlug } from "@/lib/docs";
import { i18n, prefixedLanguages } from "@/lib/i18n";
import {
  getPageMarkdown,
  markdownFileSlug,
  pageSlugFromMarkdown,
  siteOrigin,
} from "@/lib/markdown/llms";
import { siteConfig } from "@/lib/site-config";
import { isStaticExport } from "@/lib/static-export";

// Each page's Markdown, built at build time. Reached as `/docs/x.md` or
// with `Accept: text/markdown` (see proxy.server.ts). A static export writes
// files ending in `.md` instead (`/llms.md/x.md`), which hosts serve as is.
// Translations start with their language: `/llms.md/fr/x`.
export function generateStaticParams() {
  const all = [
    ...(prefixedLanguages().includes(i18n.defaultLanguage) ? [] : getAllDocSlugs()),
    ...prefixedLanguages().flatMap((lang) => getAllDocSlugs(lang).map(({ slug }) => ({ slug: [lang, ...slug] }))),
  ];
  return isStaticExport ? all.map(({ slug }) => ({ slug: markdownFileSlug(slug) })) : all;
}

/** `["fr", "a"]` → the French page `a`; anything else is in the default language. */
function findPage(slug: string[]) {
  const [first, ...rest] = slug;
  if (first && prefixedLanguages().includes(first)) {
    return getDocBySlug(pageSlugFromMarkdown(rest.length ? rest : []), first);
  }
  return getDocBySlug(pageSlugFromMarkdown(slug));
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug } = await params;
  const page = findPage(slug ?? []);
  if (!page) {
    return new Response("Not found\n", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  const origin = siteOrigin(siteConfig.url);
  return new Response(await getPageMarkdown(page, origin), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      Vary: "Accept",
      // The HTML page is the one search engines should list.
      Link: `<${origin}${page.href}>; rel="canonical"`,
      "X-Robots-Tag": "noindex",
    },
  });
}
