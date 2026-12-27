import Link from "next/link";
import { focusRing } from "@/lib/a11y";
import { formatDate, tagHref, type Post } from "@/lib/blog";
import { cn } from "@/lib/utils";

/** Date and authors of a post, e.g. "December 26, 2026 · Ada Lovelace". */
export function PostMeta({ post, className }: { post: Post; className?: string }) {
  return (
    <p className={cn("text-sm text-muted-foreground", className)}>
      <time dateTime={post.date.toISOString()}>{formatDate(post.date)}</time>
      {post.authors.length ? <> · {post.authors.join(", ")}</> : null}
    </p>
  );
}

/** A post's tags as links to their tag pages. */
export function PostTags({ post }: { post: Post }) {
  if (post.tags.length === 0) return null;
  return (
    <ul aria-label="Tags" className="flex flex-wrap gap-2">
      {post.tags.map((tag) => (
        <li key={tag.slug}>
          <Link
            href={tagHref(tag.name)}
            className={cn(
              focusRing,
              "inline-flex min-h-11 items-center rounded-md border border-border px-3 text-sm text-foreground hover:bg-muted"
            )}
          >
            {tag.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Posts as a list of titles, dates, descriptions and tags. */
export function PostList({ posts, headingLevel = 2 }: { posts: Post[]; headingLevel?: 2 | 3 }) {
  if (posts.length === 0) {
    return <p className="text-muted-foreground">No posts yet.</p>;
  }
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <ol className="divide-y divide-border border-y border-border">
      {posts.map((post) => (
        <li key={post.slug}>
          <article className="space-y-3 py-8">
            <PostMeta post={post} />
            <Heading className="font-serif text-2xl font-medium tracking-tight text-foreground">
              <Link
                href={post.href}
                className={cn(focusRing, "underline decoration-transparent underline-offset-4 hover:decoration-foreground")}
              >
                {post.frontmatter.title}
              </Link>
            </Heading>
            {post.frontmatter.description ? (
              <p className="max-w-[70ch] leading-relaxed text-muted-foreground">{post.frontmatter.description}</p>
            ) : null}
            <PostTags post={post} />
          </article>
        </li>
      ))}
    </ol>
  );
}
