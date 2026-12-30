import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { PostMeta, PostTags } from "@/components/blog/post-list";
import { focusRing } from "@/lib/a11y";
import type { Post } from "@/lib/blog";
import { cn } from "@/lib/utils";

/**
 * A blog post as its page shows it, around content already rendered: the
 * post page and the editor's preview use it.
 */
export function PostArticle({ post, content, math, children }: { post: Post; content: ReactNode; math: boolean; children?: ReactNode }) {
  return (
    <article aria-labelledby="post-title" lang={post.frontmatter.lang} className="mx-auto max-w-[70ch] px-6 py-16">
      {children}
      {math ? (
        // eslint-disable-next-line @next/next/no-css-tags -- loaded only on pages with math
        <link rel="stylesheet" href="/katex/katex.min.css" precedence="default" />
      ) : null}
      <Link
        href="/blog"
        className={cn(focusRing, "inline-flex min-h-11 items-center gap-1 text-sm text-foreground underline decoration-border underline-offset-[3px] hover:decoration-foreground")}
      >
        <ChevronLeft aria-hidden className="size-4" />
        All posts
      </Link>
      <header className="mt-6 space-y-4">
        <PostMeta post={post} />
        <h1 id="post-title" className="font-serif text-4xl font-medium leading-tight tracking-tight text-balance text-foreground">
          {post.frontmatter.title}
        </h1>
        {post.frontmatter.description ? (
          <p className="text-lg leading-relaxed text-muted-foreground">{post.frontmatter.description}</p>
        ) : null}
      </header>
      <div className="folio-prose mt-10">{content}</div>
      <footer className="mt-12 border-t border-border pt-6">
        <PostTags post={post} />
      </footer>
    </article>
  );
}
