import { excerpt, queryTerms } from "./highlight";
import { toDocuments, type SearchDocument, type SearchIndex, type SearchProvider, type SearchResult } from "./types";

const SCHEMA = {
  page: "string",
  heading: "string",
  content: "string",
} as const;

/** Languages Orama splits words for (its names), keyed by language code. */
const ORAMA_LANGUAGES: Record<string, string> = {
  ar: "arabic", hy: "armenian", bg: "bulgarian", cs: "czech", da: "danish", nl: "dutch",
  en: "english", fi: "finnish", fr: "french", de: "german", el: "greek", hu: "hungarian",
  id: "indonesian", ga: "irish", it: "italian", lt: "lithuanian", ne: "nepali", no: "norwegian",
  nb: "norwegian", pt: "portuguese", ro: "romanian", ru: "russian", sr: "serbian", sl: "slovenian",
  es: "spanish", sv: "swedish", ta: "tamil", tr: "turkish", uk: "ukrainian", sa: "sanskrit",
};

// Scripts written without spaces between words.
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u;

/**
 * Splits text into words in any script, for languages Orama has no rules
 * for. Text without spaces (Chinese, Japanese) is indexed as single
 * characters and pairs of characters, so a query finds the words inside;
 * a query of two or more characters is matched by its pairs only.
 */
function unicodeTokenizer(): {
  language: string;
  normalizationCache: Map<string, string>;
  tokenize: (raw: string, language?: string, prop?: string) => string[];
} {
  return {
    language: "unicode",
    normalizationCache: new Map(),
    // Orama passes `prop` when indexing and leaves it out for the query.
    tokenize(raw, _language, prop) {
      const indexing = prop !== undefined;
      const tokens = new Set<string>();
      for (const word of raw.toLowerCase().normalize("NFKC").split(/[^\p{L}\p{N}\p{M}]+/u)) {
        if (!word) continue;
        if (!UNSPACED.test(word)) {
          tokens.add(word);
          continue;
        }
        const chars = [...word];
        chars.forEach((char, i) => {
          if (indexing || chars.length === 1) tokens.add(char);
          if (i + 1 < chars.length) tokens.add(char + chars[i + 1]);
        });
      }
      return [...tokens];
    },
  };
}

/** How Orama should split words for `lang`. */
function tokenizerFor(lang: string) {
  const language = ORAMA_LANGUAGES[lang.split("-")[0].toLowerCase()];
  return language ? { language } : { components: { tokenizer: unicodeTokenizer() } };
}

/**
 * Searches in the browser with Orama. The index is fetched and built on the
 * first query, so pages that never open search pay nothing. `lang` is the
 * language of the pages, which decides how words are split.
 */
export function createBuiltinSearch(
  indexUrl = "/api/search",
  lang = "en",
  /** More pages for this reader (pages only they may read); `null` adds none. */
  extra?: () => Promise<SearchIndex | null | undefined>
): SearchProvider {
  return createOramaSearch(async () => {
    const [response, more] = await Promise.all([fetch(indexUrl), extra?.().catch(() => null)]);
    if (!response.ok) throw new Error(`Search index: HTTP ${response.status}`);
    const index = (await response.json()) as SearchIndex;
    if (!more?.pages.length) return index;
    const known = new Set(index.pages.map((page) => page.href));
    return { ...index, pages: [...index.pages, ...more.pages.filter((page) => !known.has(page.href))] };
  }, lang);
}

/**
 * Orama search over an index from `loadIndex`, loaded on the first query.
 * The browser fetches the index; the server (MCP, Ask AI) builds it.
 */
export function createOramaSearch(loadIndex: () => Promise<SearchIndex>, lang = "en"): SearchProvider {
  let ready: Promise<{
    orama: typeof import("@orama/orama");
    db: unknown;
    byId: Map<string, SearchDocument>;
  }> | null = null;

  function load() {
    ready ??= (async () => {
      const [orama, index] = await Promise.all([import("@orama/orama"), loadIndex()]);
      const documents = toDocuments(index);
      const db = orama.create({ schema: SCHEMA, ...tokenizerFor(lang) } as Parameters<typeof orama.create>[0]);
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
