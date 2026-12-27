/** One searchable unit: a page's intro or the text under one heading. */
export type SearchDocument = {
  /** `href` plus `#anchor` for a section. Unique. */
  id: string;
  /** Page URL, without the anchor. */
  href: string;
  /** Heading id, or empty for the page itself. */
  anchor: string;
  /** Page title. */
  page: string;
  /** Heading text, or empty for the page itself. */
  heading: string;
  /** Plain text: the page description, or the section's text. */
  content: string;
};

/**
 * What `GET /api/search` returns: pages with their sections as
 * `[anchor, heading, text]` tuples, which keeps the JSON small. Expand with
 * `toDocuments`.
 */
export type SearchIndex = {
  version: 1;
  pages: {
    href: string;
    title: string;
    /** Description and text before the first heading. */
    intro: string;
    sections: [anchor: string, heading: string, text: string][];
  }[];
};

export function toDocuments(index: SearchIndex): SearchDocument[] {
  return index.pages.flatMap((page) => [
    { id: page.href, href: page.href, anchor: "", page: page.title, heading: "", content: page.intro },
    ...page.sections.map(([anchor, heading, content]) => ({
      id: `${page.href}#${anchor}`,
      href: page.href,
      anchor,
      page: page.title,
      heading,
      content,
    })),
  ]);
}

export type SearchResult = {
  id: string;
  /** Where the result links to, with the anchor for sections. */
  url: string;
  /** Page URL, for grouping results by page. */
  pageUrl: string;
  page: string;
  heading: string;
  /** A short piece of the matching text. */
  excerpt: string;
};

export type SearchOptions = {
  /** Not used by the built-in search, which loads one index per language. */
  locale?: string;
  /** Restrict to a section or tag (later phase). */
  tag?: string;
  limit?: number;
  signal?: AbortSignal;
};

/**
 * Where results come from. The built-in provider searches in the browser;
 * hosted engines (Algolia, Orama Cloud, Typesense, Meilisearch) only have
 * to implement this.
 */
export interface SearchProvider {
  query(query: string, options?: SearchOptions): Promise<SearchResult[]>;
}
