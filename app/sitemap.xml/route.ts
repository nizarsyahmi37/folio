import { xml } from "@/lib/feed/feed";
import { absoluteUrl } from "@/lib/seo";
import { sitePages } from "@/lib/site-pages";

// A route handler rather than app/sitemap.ts: metadata routes can't be
// written as files by `output: "export"` while Cache Components are on.

/**
 * `/sitemap.xml`: every published page, with its last change when known.
 * Translated pages list each other as `hreflang` alternates.
 */
export function GET() {
  const urls = sitePages()
    .filter((page) => !page.draft)
    .map((page) => {
      const lastmod = page.lastModified ? `\n    <lastmod>${page.lastModified.toISOString()}</lastmod>` : "";
      const alternates = Object.entries(page.alternates ?? {})
        .map(([lang, href]) => `\n    <xhtml:link rel="alternate" hreflang="${xml(lang)}" href="${xml(absoluteUrl(href))}"/>`)
        .join("");
      return `  <url>\n    <loc>${xml(absoluteUrl(page.href))}</loc>${lastmod}${alternates}\n  </url>`;
    })
    .join("\n");
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls}
</urlset>
`;
  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}

// Lets `output: "export"` write this route as a file.
export function generateStaticParams() {
  return [{}];
}
