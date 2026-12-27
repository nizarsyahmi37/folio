import { Rss } from "lucide-react";
import Link from "next/link";
import { PostList } from "@/components/blog/post-list";
import { focusRing } from "@/lib/a11y";
import { getPosts, getTags } from "@/lib/blog";
import { pageMetadata } from "@/lib/seo";
import { siteConfig } from "@/lib/site-config";
import { cn } from "@/lib/utils";

const description = `News and writing from ${siteConfig.name}.`;

export const metadata = {
  ...pageMetadata({ title: "Blog", description, href: "/blog" }),
  alternates: {
    canonical: "/blog",
    types: { "application/rss+xml": "/blog/rss.xml", "application/atom+xml": "/blog/atom.xml" },
  },
};

export default function BlogPage() {
  const posts = getPosts();
  const tags = getTags();
  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-3">
          <h1 className="font-serif text-4xl font-medium tracking-tight text-foreground">Blog</h1>
          <p className="text-lg text-muted-foreground">{description}</p>
        </div>
        <a
          href="/blog/rss.xml"
          className={cn(focusRing, "inline-flex min-h-11 items-center gap-2 text-sm text-foreground underline decoration-border underline-offset-[3px] hover:decoration-foreground")}
        >
          <Rss aria-hidden className="size-4" />
          RSS feed
        </a>
      </div>
      {tags.length ? (
        <nav aria-label="Tags" className="mt-10">
          <ul className="flex flex-wrap gap-2">
            {tags.map((tag) => (
              <li key={tag.slug}>
                <Link
                  href={`/blog/tags/${tag.slug}`}
                  className={cn(
                    focusRing,
                    "inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-3 text-sm text-foreground hover:bg-muted"
                  )}
                >
                  {tag.name}
                  <span className="text-muted-foreground">
                    {tag.count}
                    <span className="sr-only"> {tag.count === 1 ? "post" : "posts"}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      <div className="mt-10">
        <PostList posts={posts} />
      </div>
    </div>
  );
}
