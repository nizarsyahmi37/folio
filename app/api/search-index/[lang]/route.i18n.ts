import { getDocs } from "@/lib/docs";
import { i18n } from "@/lib/i18n";
import { buildSearchIndex } from "@/lib/search/build-index";
import { freshContent } from "@/lib/source/refresh";

// The search index for one language, e.g. /api/search-index/fr. Built
// when a language has a URL prefix (lib/i18n.ts); /api/search stays the
// default language's. (A static export can't have both /api/search and
// /api/search/fr: one is a file, the other a folder.)
export async function GET(_request: Request, { params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!i18n.languages.includes(lang)) return new Response("Not found", { status: 404 });
  await freshContent();
  return Response.json(buildSearchIndex(getDocs(lang).pages));
}

export function generateStaticParams() {
  return i18n.languages.map((lang) => ({ lang }));
}
