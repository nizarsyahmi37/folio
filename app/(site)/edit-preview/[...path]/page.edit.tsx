import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { DocArticle } from "@/app/_docs/doc-page";
import { PostArticle } from "@/components/blog/post-article";
import { ChangelogItem, ChangelogList } from "@/components/changelog/changelog-item";
import { PreviewBridge } from "@/components/editor/preview-bridge";
import { toPost } from "@/lib/blog";
import { toChangelogEntry } from "@/lib/changelog";
import { entrySchema, parseWith, postSchema } from "@/lib/collections/schema";
import { getAllDocs } from "@/lib/docs";
import { getDraft } from "@/lib/editor/drafts";
import { editorEnabled, editTarget, readSource, type EditTarget } from "@/lib/editor/files";
import { contentLineOffset } from "@/lib/editor/text";
import { splitFrontmatter } from "@/lib/frontmatter";
import { docsBase, i18n, textDirection } from "@/lib/i18n";
import { renderDoc } from "@/lib/mdx/render";
import { parseFrontmatter } from "@/lib/source/schema";

// The editor's preview (`npm run edit`): the page, post or changelog entry
// as the site renders it, from the text in the editor rather than the file.
// Shown in a frame next to the source; components/editor/preview-bridge.tsx
// talks to the editor.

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

/** The draft drawn the way its page draws it, and the language it is in. */
async function render(target: EditTarget, source: string): Promise<{ lang: string; article: ReactNode }> {
  const { data, content } = splitFrontmatter(source, target.file);
  const options = { sourceLines: true };
  const entry = { slug: target.collection === "docs" ? "" : target.slug, filePath: target.file, content };

  if (target.collection === "docs") {
    const { doc, lang } = target;
    const frontmatter = parseFrontmatter(data, target.file);
    const page = { ...doc, content, frontmatter: { ...frontmatter, title: frontmatter.title ?? doc.frontmatter.title } };
    const rendered = await renderDoc(content, doc.filePath, doc.language ?? lang, docsBase(lang), options);
    return { lang, article: <DocArticle doc={page} lang={lang} docs={getAllDocs(lang)} rendered={rendered} /> };
  }

  if (target.collection === "blog") {
    const post = toPost({ ...entry, frontmatter: parseWith(postSchema, data, target.file) });
    const { content: body, math } = await renderDoc(content, target.file, undefined, undefined, options);
    return { lang: post.frontmatter.lang ?? i18n.defaultLanguage, article: <PostArticle post={post} content={body} math={math} /> };
  }

  const item = toChangelogEntry({ ...entry, frontmatter: parseWith(entrySchema, data, target.file) });
  const { content: body, math } = await renderDoc(content, target.file, undefined, undefined, options);
  return {
    lang: i18n.defaultLanguage,
    article: (
      <div className="mx-auto max-w-3xl px-6 py-16">
        {math ? (
          // eslint-disable-next-line @next/next/no-css-tags -- loaded only when the entry has math
          <link rel="stylesheet" href="/katex/katex.min.css" precedence="default" />
        ) : null}
        <ChangelogList>
          <ChangelogItem entry={item} content={body} />
        </ChangelogList>
      </div>
    ),
  };
}

async function Preview({ params }: Props) {
  if (!editorEnabled()) notFound();
  const file = (await params).path.map(decodeURIComponent).join("/");
  const target = editTarget(file);
  const source = getDraft(file) ?? readSource(file);
  if (!target || source === null) notFound();

  let problem: string | null = null;
  let result: Awaited<ReturnType<typeof render>> | null = null;
  try {
    result = await render(target, source);
  } catch (error) {
    problem = (error as Error).message;
  }
  const lang = result?.lang ?? (target.collection === "docs" ? target.lang : i18n.defaultLanguage);

  return (
    <main id="main-content" tabIndex={-1} lang={lang} dir={textDirection(lang)} className="min-h-svh bg-background outline-none">
      <PreviewBridge lineOffset={contentLineOffset(source)} error={problem} />
      {problem || !result ? (
        <div role="alert" className="mx-auto max-w-[70ch] px-6 py-10">
          <h1 className="font-serif text-2xl">This page can&apos;t be shown</h1>
          <p className="mt-3 text-muted-foreground">Fix the source and the preview comes back. What went wrong:</p>
          <pre className="mt-4 whitespace-pre-wrap break-words rounded-md border border-border bg-muted p-4 text-sm">{problem}</pre>
        </div>
      ) : (
        result.article
      )}
    </main>
  );
}
