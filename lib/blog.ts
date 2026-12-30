import path from "node:path";
import GithubSlugger from "github-slugger";
import { cachedCollection, readCollection, type Entry } from "@/lib/collections/collection";
import { postSchema } from "@/lib/collections/schema";
import type { z } from "zod";

export type PostFrontmatter = z.output<typeof postSchema>;

export type Post = Entry<PostFrontmatter> & {
  href: string;
  date: Date;
  authors: string[];
  tags: { name: string; slug: string }[];
};

/** The folder blog posts are read from. */
export const BLOG_DIR = path.join(process.cwd(), "content/blog");

export function tagSlug(tag: string): string {
  return new GithubSlugger().slug(tag);
}

export function tagHref(tag: string): string {
  return `/blog/tags/${tagSlug(tag)}`;
}

/** A post from its file: its URL, date, authors and tags. */
export function toPost(entry: Entry<PostFrontmatter>): Post {
  const { frontmatter } = entry;
  return {
    ...entry,
    href: `/blog/${entry.slug}`,
    date: frontmatter.date,
    authors: [...(frontmatter.authors ?? []), ...(frontmatter.author ?? [])],
    tags: (frontmatter.tags ?? []).map((name) => ({ name, slug: tagSlug(name) })),
  };
}

const allPosts = cachedCollection(() =>
  readCollection(BLOG_DIR, postSchema)
    .map(toPost)
    .sort((a, b) => b.date.getTime() - a.date.getTime() || a.slug.localeCompare(b.slug))
);

/** Every post, drafts included, newest first. */
export function getAllPosts(): Post[] {
  return allPosts();
}

/** Published posts, newest first: the list, tags, feeds and sitemap use these. */
export function getPosts(): Post[] {
  return allPosts().filter((post) => !post.frontmatter.draft);
}

export function getPost(slug: string): Post | null {
  return allPosts().find((post) => post.slug === slug) ?? null;
}

/** Tags of published posts, with how many posts use each, most used first. */
export function getTags(): { name: string; slug: string; count: number }[] {
  const tags = new Map<string, { name: string; slug: string; count: number }>();
  for (const post of getPosts()) {
    for (const tag of post.tags) {
      const entry = tags.get(tag.slug) ?? { ...tag, count: 0 };
      entry.count += 1;
      tags.set(tag.slug, entry);
    }
  }
  return [...tags.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function getPostsByTag(slug: string): Post[] {
  return getPosts().filter((post) => post.tags.some((tag) => tag.slug === slug));
}

/** `December 26, 2026`, in UTC so a date-only value doesn't shift a day. */
export function formatDate(date: Date): string {
  return date.toLocaleDateString("en", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}
