import { excerpt, queryTerms } from "./highlight";
import { toDocuments, type SearchDocument, type SearchIndex, type SearchProvider, type SearchResult } from "./types";

const SCHEMA = {
  page: "string",
  heading: "string",
  content: "string",
} as const;

/**
 * Searches in the browser with Orama. The index is fetched and built on the
 * first query, so pages that never open search pay nothing.
 */
export function createBuiltinSearch(indexUrl = "/api/search"): SearchProvider {
  return createOramaSearch(async () => {
    const response = await fetch(indexUrl);
    if (!response.ok) throw new Error(`Search index: HTTP ${response.status}`);
    return (await response.json()) as SearchIndex;
  });
}

/**
 * Orama search over an index from `loadIndex`, loaded on the first query.
 * The browser fetches the index; the server (MCP, Ask AI) builds it.
 */
export function createOramaSearch(loadIndex: () => Promise<SearchIndex>): SearchProvider {
  let ready: Promise<{
    orama: typeof import("@orama/orama");
    db: unknown;
    byId: Map<string, SearchDocument>;
  }> | null = null;

  function load() {
    ready ??= (async () => {
      const [orama, index] = await Promise.all([import("@orama/orama"), loadIndex()]);
      const documents = toDocuments(index);
      const db = orama.create({ schema: SCHEMA });
      await orama.insertMultiple(
        db,
        documents.map((d) => ({
          id: d.id,
          page: d.page,
          heading: d.heading,
          content: d.content,
        }))
      );
      return { orama, db, byId: new Map(documents.map((d) => [d.id, d])) };
    })().catch((error) => {
      ready = null;
      throw error;
    });
    return ready;
  }

  return {
    async query(query, options = {}) {
      const term = query.trim();
      if (!term) return [];
      const { orama, db, byId } = await load();
      options.signal?.throwIfAborted();
      const found = await orama.search(db as Parameters<typeof orama.search>[0], {
        term,
        properties: ["page", "heading", "content"],
        boost: { page: 3, heading: 2 },
        tolerance: term.length > 4 ? 1 : 0,
        limit: options.limit ?? 24,
      });
      const terms = queryTerms(term);
      const results: SearchResult[] = [];
      for (const hit of found.hits) {
        const doc = byId.get(String(hit.id));
        if (!doc) continue;
        results.push({
          id: doc.id,
          url: doc.anchor ? `${doc.href}#${doc.anchor}` : doc.href,
          pageUrl: doc.href,
          page: doc.page,
          heading: doc.heading,
          excerpt: excerpt(doc.content, terms),
        });
      }
      return results;
    },
  };
}
