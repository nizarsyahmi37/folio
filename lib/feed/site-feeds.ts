import { getPosts } from "@/lib/blog";
import { getChangelog } from "@/lib/changelog";
import { absoluteUrl } from "@/lib/seo";
import { siteConfig } from "@/lib/site-config";
import type { Feed } from "./feed";

/** The blog as a feed, newest post first. */
export function blogFeed(feedPath: string): Feed {
  return {
    title: `${siteConfig.name} blog`,
    description: `News and writing from ${siteConfig.name}.`,
    url: absoluteUrl("/blog"),
    feedUrl: absoluteUrl(feedPath),
    items: getPosts().map((post) => ({
      title: post.frontmatter.title,
      url: absoluteUrl(post.href),
      date: post.date,
      description: post.frontmatter.description,
      authors: post.authors,
      categories: post.tags.map((tag) => tag.name),
    })),
  };
}

/** The changelog as a feed; each item links to its entry on the page. */
export function changelogFeed(feedPath: string): Feed {
  return {
    title: `${siteConfig.name} changelog`,
    description: `What's new in ${siteConfig.name}.`,
    url: absoluteUrl("/changelog"),
    feedUrl: absoluteUrl(feedPath),
    items: getChangelog().map((entry) => ({
      title: entry.frontmatter.version
        ? `${entry.frontmatter.title} (${entry.frontmatter.version})`
        : entry.frontmatter.title,
      url: absoluteUrl(entry.href),
      date: entry.date,
      description: entry.frontmatter.description,
    })),
  };
}
