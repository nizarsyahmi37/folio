import { absoluteUrl } from "@/lib/seo";
import { sitePages } from "@/lib/site-pages";

// A route handler rather than app/sitemap.ts: metadata routes can't be
// written as files by `output: "export"` while Cache Components are on.

function xml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** `/sitemap.xml`: every published page, with its last change when known. */
export function GET() {
  const urls = sitePages()
    .filter((page) => !page.draft)
    .map((page) => {
      const lastmod = page.lastModified ? `\n    <lastmod>${page.lastModified.toISOString()}</lastmod>` : "";
      return `  <url>\n    <loc>${xml(absoluteUrl(page.href))}</loc>${lastmod}\n  </url>`;
    })
    .join("\n");
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}

// Lets `output: "export"` write this route as a file.
export function generateStaticParams() {
  return [{}];
}
