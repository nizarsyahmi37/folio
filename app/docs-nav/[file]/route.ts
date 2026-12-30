import { getDocsNavTree } from "@/lib/docs";
import { i18n } from "@/lib/i18n";
import { sidebarTree } from "@/lib/nav-tree";
import { freshContent } from "@/lib/source/refresh";

// The whole public sidebar, one file per language (/docs-nav/en.json). Large
// sites send pages with only its top levels (trimNavTree in lib/nav-tree.ts)
// and the browser loads this once.
export function generateStaticParams() {
  return i18n.languages.map((lang) => ({ file: `${lang}.json` }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const lang = file.replace(/\.json$/, "");
  if (!file.endsWith(".json") || !i18n.languages.includes(lang)) {
    return new Response("Not found", { status: 404 });
  }
  await freshContent();
  return Response.json(sidebarTree(getDocsNavTree(lang)));
}
