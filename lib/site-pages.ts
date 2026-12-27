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
 * the home page and the docs.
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


  return pages;
}
