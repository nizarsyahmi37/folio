import { socialImage } from "@/lib/og/image";
import { hrefFromOgSegments, ogSegments } from "@/lib/seo";
import { sitePages } from "@/lib/site-pages";
import { freshContent } from "@/lib/source/refresh";
import { isStaticExport } from "@/lib/static-export";

// Social images for every page: `/og/docs/getting-started.png` for
// `/docs/getting-started`. Frontmatter `image` replaces a page's image in its
// metadata. The design is in lib/og/render.tsx.
//
// A server draws each image the first time it is asked for and keeps it
// (lib/og/image.ts), so a large site doesn't spend its build on images most
// pages never have shared. The build draws only the home page's. A static
// export has no server, so it draws them all.

export function generateStaticParams() {
  const pages = sitePages().filter((page) => page.image !== false);
  return (isStaticExport ? pages : pages.slice(0, 1)).map((page) => ({ slug: ogSegments(page.href) }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const href = hrefFromOgSegments(slug);
  await freshContent();
  const page = href ? sitePages().find((p) => p.href === href && p.image !== false) : undefined;
  if (!page) return new Response("Not found", { status: 404 });

  const png = await socialImage({ title: page.title, description: page.description, section: page.section });
  return new Response(png as Uint8Array<ArrayBuffer>, {
    headers: {
      "Content-Type": "image/png",
      // Social sites fetch an image once and keep their own copy.
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
    },
  });
}
