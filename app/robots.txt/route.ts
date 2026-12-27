import { absoluteUrl } from "@/lib/seo";

/** `/robots.txt`: everything may be crawled but the API and the print page; points at the sitemap. */
export function GET() {
  const body = `User-Agent: *
Allow: /
Disallow: /api/
Disallow: /print

Sitemap: ${absoluteUrl("/sitemap.xml")}
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

// Lets `output: "export"` write this route as a file.
export function generateStaticParams() {
  return [{}];
}
