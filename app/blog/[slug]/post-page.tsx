import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PostMeta, PostTags } from "@/components/blog/post-list";
import { focusRing } from "@/lib/a11y";
import { getAllPosts, getPost } from "@/lib/blog";
import { compileDoc } from "@/lib/mdx/compile";
import { articleData, breadcrumbList, graph, jsonLd, pageMetadata } from "@/lib/seo";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  const posts = getAllPosts().map((post) => ({ slug: post.slug }));
  // The build needs at least one path; this one answers 404.
  return posts.length ? posts : [{ slug: "none" }];
}

export async function generateMetadata({ params }: Props) {
  const post = getPost((await params).slug);
  if (!post) return { title: "Not found" };
  return pageMetadata({
    title: post.frontmatter.title,
    description: post.frontmatter.description,
    href: post.href,
    type: "article",
    image: post.frontmatter.image,
    draft: post.frontmatter.draft,
    published: post.date,
    authors: post.authors,
    tags: post.tags.map((tag) => tag.name),
  });
}

export default async function PostPage({ params }: Props) {
  const post = getPost((await params).slug);
  if (!post) notFound();

  const { content, math } = await compileDoc(post.content, post.filePath);
  const structuredData = graph(
    articleData({
      type: "BlogPosting",
      title: post.frontmatter.title,
      description: post.frontmatter.description,
      href: post.href,
      image: post.frontmatter.image,
      published: post.date,
      authors: post.authors,
      keywords: post.tags.map((tag) => tag.name),
      lang: post.frontmatter.lang,
    }),
    breadcrumbList([
      { title: "Blog", href: "/blog" },
      { title: post.frontmatter.title, href: post.href },
    ])
  );

  return (
    <article
      aria-labelledby="post-title"
      lang={post.frontmatter.lang}
      className="mx-auto max-w-[70ch] px-6 py-16"
    >
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structuredData) }} />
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
