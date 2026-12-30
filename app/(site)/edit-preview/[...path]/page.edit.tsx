import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DocArticle } from "@/app/_docs/doc-page";
import { PreviewBridge } from "@/components/editor/preview-bridge";
import { getAllDocs } from "@/lib/docs";
import { getDraft } from "@/lib/editor/drafts";
import { editorEnabled, pageForFile, readSource } from "@/lib/editor/files";
import { contentLineOffset } from "@/lib/editor/text";
import { splitFrontmatter } from "@/lib/frontmatter";
import { docsBase, textDirection } from "@/lib/i18n";
import { renderDoc } from "@/lib/mdx/render";
import { parseFrontmatter } from "@/lib/source/schema";

// The editor's preview (`npm run edit`): the page as the site renders it,
// from the text in the editor rather than the file. Shown in a frame next
// to the source; components/editor/preview-bridge.tsx talks to the editor.

export const metadata = { title: "Preview", robots: { index: false, follow: false } };

type Props = { params: Promise<{ path: string[] }> };

// Rendered per request from the editor's text, so in Suspense.
export default function PreviewPage(props: Props) {
  return (
    <Suspense>
      <Preview {...props} />
    </Suspense>
  );
}

async function Preview({ params }: Props) {
  if (!editorEnabled()) notFound();
  const file = (await params).path.map(decodeURIComponent).join("/");
  const found = pageForFile(file);
  const source = getDraft(file) ?? readSource(file);
  if (!found || source === null) notFound();
  const { doc, lang } = found;

  let problem: string | null = null;
  let page: typeof doc = doc;
  let rendered: Awaited<ReturnType<typeof renderDoc>> | undefined;
  try {
    const { data, content } = splitFrontmatter(source, file);
    const frontmatter = parseFrontmatter(data, file);
    page = { ...doc, content, frontmatter: { ...frontmatter, title: frontmatter.title ?? doc.frontmatter.title } };
    rendered = await renderDoc(content, doc.filePath, doc.language ?? lang, docsBase(lang), { sourceLines: true });
  } catch (error) {
    problem = (error as Error).message;
  }

  return (
    <main id="main-content" tabIndex={-1} lang={lang} dir={textDirection(lang)} className="min-h-svh bg-background outline-none">
      <PreviewBridge lineOffset={contentLineOffset(source)} error={problem} />
      {problem || !rendered ? (
        <div role="alert" className="mx-auto max-w-[70ch] px-6 py-10">
          <h1 className="font-serif text-2xl">This page can&apos;t be shown</h1>
          <p className="mt-3 text-muted-foreground">Fix the source and the preview comes back. What went wrong:</p>
          <pre className="mt-4 whitespace-pre-wrap break-words rounded-md border border-border bg-muted p-4 text-sm">{problem}</pre>
        </div>
      ) : (
        <DocArticle doc={page} lang={lang} docs={getAllDocs(lang)} rendered={rendered} />
      )}
    </main>
  );
}
