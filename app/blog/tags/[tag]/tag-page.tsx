import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PostList } from "@/components/blog/post-list";
import { focusRing } from "@/lib/a11y";
import { getPostsByTag, getTags } from "@/lib/blog";
import { pageMetadata } from "@/lib/seo";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ tag: string }> };

export function generateStaticParams() {
  const tags = getTags().map((tag) => ({ tag: tag.slug }));
  // The build needs at least one path; this one answers 404.
  return tags.length ? tags : [{ tag: "none" }];
}

function findTag(slug: string) {
  return getTags().find((tag) => tag.slug === slug);
}

export async function generateMetadata({ params }: Props) {
  const tag = findTag((await params).tag);
  if (!tag) return { title: "Not found" };
  return pageMetadata({
    title: `Posts tagged “${tag.name}”`,
    href: `/blog/tags/${tag.slug}`,
  });
}

export default async function TagPage({ params }: Props) {
  const tag = findTag((await params).tag);
  if (!tag) notFound();
  const posts = getPostsByTag(tag.slug);

  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <Link
        href="/blog"
        className={cn(focusRing, "inline-flex min-h-11 items-center gap-1 text-sm text-foreground underline decoration-border underline-offset-[3px] hover:decoration-foreground")}
      >
        <ChevronLeft aria-hidden className="size-4" />
        All posts
      </Link>
      <h1 className="mt-6 font-serif text-4xl font-medium tracking-tight text-foreground">
        Posts tagged “{tag.name}”
      </h1>
      <p className="mt-3 text-muted-foreground">
        {posts.length} {posts.length === 1 ? "post" : "posts"}
      </p>
      <div className="mt-10">
        <PostList posts={posts} />
      </div>
    </div>
  );
}
