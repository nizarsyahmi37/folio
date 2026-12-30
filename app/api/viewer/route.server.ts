import { draftMode } from "next/headers";
import { getViewer } from "@/lib/auth";
import { getDocs, getDocsFor } from "@/lib/docs";
import { i18n } from "@/lib/i18n";
import { sidebarTree } from "@/lib/nav-tree";
import { buildSearchIndex } from "@/lib/search/build-index";
import { freshContent } from "@/lib/source/refresh";

// What the signed-in reader sees beyond the public docs: their sidebar,
// and search over the pages only they may read. The static pages fetch it
// when sign-in is on (components/docs/viewer.ts). Never cached.
//
//   GET /api/viewer?lang=fr
export async function GET(request: Request) {
  const lang = new URL(request.url).searchParams.get("lang") ?? i18n.defaultLanguage;
  const headers = { "cache-control": "private, no-store", vary: "Cookie, Authorization" };
  if (!i18n.languages.includes(lang)) return Response.json({ error: "Unknown language" }, { status: 404, headers });
  await freshContent();
  const viewer = await getViewer();
  const { isEnabled: drafts } = await draftMode();
  if (!viewer && !drafts) return Response.json({ viewer: null }, { headers });

  const docs = getDocsFor(viewer, lang, drafts || undefined);
  const publicHrefs = new Set(getDocs(lang).pages.map((page) => page.href));
  // Drafts stay out of search, as on the public site.
  const extra = docs.pages.filter((page) => !publicHrefs.has(page.href));
  return Response.json(
    {
      viewer: viewer && { name: viewer.name ?? viewer.email ?? viewer.id ?? null },
      tree: sidebarTree(docs.tree),
      index: buildSearchIndex(extra),
    },
    { headers }
  );
}
