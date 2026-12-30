import type { Metadata } from "next";
import { siteOrigin } from "@/lib/markdown/llms";
import { siteConfig } from "@/lib/site-config";

/** The site's origin without a trailing slash, e.g. `https://docs.example.com`. */
export function origin(): string {
  return siteOrigin(siteConfig.url);
}

/** A root-relative path as an absolute URL; absolute URLs are returned as they are. */
export function absoluteUrl(path: string): string {
  return /^[a-z][a-z\d+.-]*:/i.test(path) ? path : origin() + path;
}

/** Where the generated social image for a page lives: `/docs/a` → `/og/docs/a.png`. */
export function ogImageHref(href: string): string {
  return href === "/" ? "/og/index.png" : `/og${href}.png`;
}

/** Undoes `ogImageHref` for the route's segments: `["docs", "a.png"]` → `/docs/a`. */
export function hrefFromOgSegments(segments: string[]): string | null {
  const joined = segments.join("/");
  if (!joined.endsWith(".png")) return null;
  const path = joined.slice(0, -4);
  return path === "index" ? "/" : `/${path}`;
}

/** Route params for `ogImageHref(href)`. */
export function ogSegments(href: string): string[] {
  return ogImageHref(href).slice("/og/".length).split("/");
}

type PageMetadata = {
  title: string;
  description?: string;
  href: string;
  /** `article` for docs and posts. */
  type?: "website" | "article";
  /** Frontmatter `image`; the generated social image otherwise. */
  image?: string;
  keywords?: string[];
  draft?: boolean;
  published?: Date;
  modified?: Date;
  authors?: string[];
  tags?: string[];
  /** The page's language, for `og:locale` on multilingual sites. */
  lang?: string;
};

/**
 * Canonical URL, Open Graph and Twitter cards for a page. Relative URLs are
 * resolved against `metadataBase` (the site URL, set in the root layout).
 */
export function pageMetadata(page: PageMetadata): Metadata {
  // The generated card shows the page's title, so that is its text alternative.
  const images = [{ url: page.image ?? ogImageHref(page.href), alt: page.title }];
  const article = page.type === "article";
  return {
    title: page.title,
    description: page.description,
    keywords: page.keywords,
    alternates: { canonical: page.href },
    openGraph: {
      type: article ? "article" : "website",
      title: page.title,
      description: page.description,
      url: page.href,
      siteName: siteConfig.name,
      images,
      ...(page.lang && { locale: page.lang.replace("-", "_") }),
      ...(article && {
        publishedTime: page.published?.toISOString(),
        modifiedTime: page.modified?.toISOString(),
        authors: page.authors,
        tags: page.tags,
      }),
    },
    twitter: {
      card: "summary_large_image",
      title: page.title,
      description: page.description,
      images,
    },
    // Drafts are reachable by URL but kept out of search results.
    ...(page.draft && { robots: { index: false, follow: true } }),
  };
}

/** Serializes JSON-LD for a `<script>` tag; `<` is escaped so the data can't end the tag. */
export function jsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

type Crumb = { title: string; href?: string };

/** schema.org `BreadcrumbList`; crumbs without a link, or repeating one, are left out. */
export function breadcrumbList(crumbs: Crumb[]) {
  const seen = new Set<string>();
  const items = crumbs.filter((c): c is Required<Crumb> => {
    if (!c.href || seen.has(c.href)) return false;
    seen.add(c.href);
    return true;
  });
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((crumb, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: crumb.title,
      item: absoluteUrl(crumb.href),
    })),
  };
}

type ArticleData = {
  type: "TechArticle" | "BlogPosting";
  title: string;
  description?: string;
  href: string;
  image?: string;
  published?: Date;
  modified?: Date;
  authors?: string[];
  keywords?: string[];
  lang?: string;
};

/** schema.org `TechArticle` (docs) or `BlogPosting` (blog). */
export function articleData(article: ArticleData) {
  return {
    "@type": article.type,
    headline: article.title,
    description: article.description,
    url: absoluteUrl(article.href),
    mainEntityOfPage: absoluteUrl(article.href),
    image: absoluteUrl(article.image ?? ogImageHref(article.href)),
    datePublished: article.published?.toISOString(),
    dateModified: (article.modified ?? article.published)?.toISOString(),
    author: article.authors?.length
      ? article.authors.map((name) => ({ "@type": "Person", name }))
      : { "@type": "Organization", name: siteConfig.name, url: origin() },
    publisher: { "@type": "Organization", name: siteConfig.name, url: origin() },
    keywords: article.keywords?.length ? article.keywords.join(", ") : undefined,
    inLanguage: article.lang,
  };
}

/** A JSON-LD `@graph` from several schema.org nodes. */
export function graph(...nodes: Record<string, unknown>[]) {
  return { "@context": "https://schema.org", "@graph": nodes };
}
