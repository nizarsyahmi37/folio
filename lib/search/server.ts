import { getDocs } from "@/lib/docs";
import { i18n } from "@/lib/i18n";
import { buildSearchIndex } from "./build-index";
import { createOramaSearch } from "./builtin";
import { toDocuments, type SearchProvider, type SearchResult } from "./types";

export type ServerSearchResult = SearchResult & {
  /** The whole text of the section, not just the excerpt. */
  content: string;
};

type ServerSearch = {
  query(query: string, limit?: number): Promise<ServerSearchResult[]>;
};

function create(): ServerSearch {
  const index = buildSearchIndex(getDocs().pages);
  const content = new Map(toDocuments(index).map((doc) => [doc.id, doc.content]));
  const provider: SearchProvider = createOramaSearch(async () => index, i18n.defaultLanguage);
  return {
    async query(query, limit = 8) {
      const results = await provider.query(query, { limit });
      return results.map((r) => ({ ...r, content: content.get(r.id) ?? r.excerpt }));
    },
  };
}

let cached: ServerSearch | undefined;

/**
 * The docs search, run on the server, for the MCP server and Ask AI. Built
 * once in production; in development on every call, so edits show up.
 */
export function getServerSearch(): ServerSearch {
  if (process.env.NODE_ENV !== "production") return create();
  return (cached ??= create());
}
