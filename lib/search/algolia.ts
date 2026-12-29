import { excerpt, queryTerms } from "./highlight";
import { toDocuments, type SearchIndex, type SearchProvider, type SearchResult } from "./types";

/**
 * Algolia (https://www.algolia.com) as the search provider, through its
 * REST API (no SDK). Off unless the app id, a search-only key and the
 * index are set:
 *
 *   NEXT_PUBLIC_ALGOLIA_APP_ID, NEXT_PUBLIC_ALGOLIA_SEARCH_KEY, NEXT_PUBLIC_ALGOLIA_INDEX
 *
 * `npm run sync:search` uploads the pages (it needs ALGOLIA_ADMIN_KEY, which
 * never reaches the browser). Pages with `access` stay out of the index;
 * readers who may see them search them with the built-in search instead.
 */
export type AlgoliaConfig = { appId: string; searchKey: string; indexName: string };

/** One search record: a page's intro or one section, in one language. */
export type AlgoliaRecord = {
  objectID: string;
  lang: string;
  href: string;
  anchor: string;
  page: string;
  heading: string;
  content: string;
};

const APP_ID = /^[A-Z0-9]{6,20}$/i;
const INDEX_NAME = /^[\w.-]{1,256}$/;

/** The config from the `NEXT_PUBLIC_ALGOLIA_*` variables, or null when any is missing or malformed. */
export function algoliaConfig(env: Record<string, string | undefined> = {
  NEXT_PUBLIC_ALGOLIA_APP_ID: process.env.NEXT_PUBLIC_ALGOLIA_APP_ID,
  NEXT_PUBLIC_ALGOLIA_SEARCH_KEY: process.env.NEXT_PUBLIC_ALGOLIA_SEARCH_KEY,
  NEXT_PUBLIC_ALGOLIA_INDEX: process.env.NEXT_PUBLIC_ALGOLIA_INDEX,
}): AlgoliaConfig | null {
  const appId = env.NEXT_PUBLIC_ALGOLIA_APP_ID?.trim() ?? "";
  const searchKey = env.NEXT_PUBLIC_ALGOLIA_SEARCH_KEY?.trim() ?? "";
  const indexName = env.NEXT_PUBLIC_ALGOLIA_INDEX?.trim() ?? "";
  if (!APP_ID.test(appId) || !searchKey || !INDEX_NAME.test(indexName)) return null;
  return { appId, searchKey, indexName };
}

/** Search records for one language's index. */
export function algoliaRecords(index: SearchIndex, lang: string): AlgoliaRecord[] {
  return toDocuments(index).map((doc) => ({
    objectID: `${lang}:${doc.id}`,
    lang,
    href: doc.href,
    anchor: doc.anchor,
    page: doc.page,
    heading: doc.heading,
    // Algolia limits a record to 10 KB (100 KB on paid plans).
    content: doc.content.slice(0, 8000),
  }));
}

/** Index settings `npm run sync:search` applies. */
export const ALGOLIA_SETTINGS = {
  searchableAttributes: ["page", "heading", "content"],
  attributesForFaceting: ["filterOnly(lang)"],
  attributesToRetrieve: ["href", "anchor", "page", "heading", "content"],
  attributesToHighlight: [],
  distinct: false,
};

/** Searches the Algolia index in the browser, with this page's language only. */
export function createAlgoliaSearch(config: AlgoliaConfig, lang: string): SearchProvider {
  const url = `https://${config.appId}-dsn.algolia.net/1/indexes/${encodeURIComponent(config.indexName)}/query`;
  return {
    async query(query, options = {}) {
      const term = query.trim();
      if (!term) return [];
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "X-Algolia-Application-Id": config.appId,
          "X-Algolia-API-Key": config.searchKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          query: term,
          hitsPerPage: options.limit ?? 24,
          filters: `lang:"${lang.replace(/"/g, "")}"`,
        }),
        signal: options.signal,
      });
      if (!response.ok) throw new Error(`Algolia: HTTP ${response.status}`);
      const { hits } = (await response.json()) as { hits: (AlgoliaRecord & { objectID: string })[] };
      const terms = queryTerms(term);
      return hits.map(
        (hit): SearchResult => ({
          id: hit.objectID,
          url: hit.anchor ? `${hit.href}#${hit.anchor}` : hit.href,
          pageUrl: hit.href,
          page: hit.page,
          heading: hit.heading,
          excerpt: excerpt(hit.content ?? "", terms),
        })
      );
    },
  };
}
