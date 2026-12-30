import { notFound } from "next/navigation";
import { PostArticle } from "@/components/blog/post-article";
import { getAllPosts, getPost } from "@/lib/blog";
import { compileDoc } from "@/lib/mdx/compile";
import { articleData, breadcrumbList, graph, jsonLd, pageMetadata } from "@/lib/seo";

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
    <PostArticle post={post} content={content} math={math}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structuredData) }} />
    </PostArticle>
  );
}
