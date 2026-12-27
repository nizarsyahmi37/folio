import { getAllPosts, getTags } from "@/lib/blog";
import { getChangelog } from "@/lib/changelog";
import { getAlternates, getDocs, hasOwnSocialImage, isFallback } from "@/lib/docs";
import { i18n } from "@/lib/i18n";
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
  /** The same page in each language, for `hreflang` links in the sitemap. */
  alternates?: Record<string, string>;
  /** False when the page uses another page's social image (see `docSocialImage`). */
  image?: boolean;
};

/**
 * Every page of the site that gets a social image and a sitemap entry:
 * the home page, the docs (each translation too), the blog and the
 * changelog. Pages shown in a language without a translation are left out:
 * they point search engines at the original.
 */
export function sitePages(): SitePage[] {
  const pages: SitePage[] = [
    { href: "/", title: siteConfig.tagline, description: siteConfig.description, section: "" },
  ];
  for (const lang of i18n.languages) {
    const docs = getDocs(lang);
    for (const page of docs.pages) {
      if (lang !== i18n.defaultLanguage && isFallback(page, lang)) continue;
      const section = docs.getBreadcrumbs(page.slug)[0]?.title ?? "Docs";
      const alternates = getAlternates(page.slug);
      pages.push({
        href: page.href,
        title: page.frontmatter.title,
        description: page.frontmatter.description,
        section,
        lastModified: page.lastModified,
        draft: page.frontmatter.draft,
        ...(Object.keys(alternates).length > 1 && { alternates }),
        ...(!hasOwnSocialImage(page, lang) && { image: false }),
      });
    }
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
