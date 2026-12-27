import { getAllPosts, getTags } from "@/lib/blog";
import { getChangelog } from "@/lib/changelog";
import { getDocs } from "@/lib/docs";
import { siteConfig } from "@/lib/site-config";

export type SitePage = {
  href: string;
  title: string;
  description?: string;
  /** Shown above the title in social images, e.g. a docs section. */
  section: string;
  lastModified?: Date;
  /** Kept out of the sitemap. */
  draft?: boolean;
};

/**
 * Every page of the site that gets a social image and a sitemap entry:
 * the home page, the docs, the blog and the changelog.
 */
export function sitePages(): SitePage[] {
  const docs = getDocs();
  const pages: SitePage[] = [
    { href: "/", title: siteConfig.tagline, description: siteConfig.description, section: "" },
  ];
  for (const page of docs.pages) {
    const section = docs.getBreadcrumbs(page.slug)[0]?.title ?? "Docs";
    pages.push({
      href: page.href,
      title: page.frontmatter.title,
      description: page.frontmatter.description,
      section,
      lastModified: page.lastModified,
      draft: page.frontmatter.draft,
    });
  }

  const posts = getAllPosts();
  const changelog = getChangelog();
  if (posts.length) {
    pages.push({
      href: "/blog",
      title: "Blog",
      description: `News and writing from ${siteConfig.name}.`,
      section: "",
      lastModified: posts.find((p) => !p.frontmatter.draft)?.date,
    });
  }
  for (const post of posts) {
    pages.push({
      href: post.href,
      title: post.frontmatter.title,
      description: post.frontmatter.description,
      section: "Blog",
      lastModified: post.date,
      draft: post.frontmatter.draft,
    });
  }
  for (const tag of getTags()) {
    pages.push({ href: `/blog/tags/${tag.slug}`, title: `Posts tagged “${tag.name}”`, section: "Blog" });
  }
  if (changelog.length) {
    pages.push({
      href: "/changelog",
      title: "Changelog",
      description: `What's new in ${siteConfig.name}.`,
      section: "",
      lastModified: changelog[0].date,
    });
  }
  return pages;
}
