import { getAllDocSlugs, getDocBySlug } from "@/lib/docs";
import { getPageMarkdown, siteOrigin } from "@/lib/markdown/llms";
import { siteConfig } from "@/lib/site-config";

// Each page's Markdown, built at build time. Reached as `/docs/x.md` or
// with `Accept: text/markdown` (see proxy.ts).
export function generateStaticParams() {
  return getAllDocSlugs();
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug } = await params;
  const page = getDocBySlug(slug ?? []);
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
