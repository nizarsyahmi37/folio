import type { SourceConfig } from "./source/adapters/types";

export type ContentConfig = {
  /**
   * Where the docs come from. `fs` (the default) reads content/docs.
   * Other sources are copied into `.folio-cache/content` by
   * `npm run sync:content` before `dev` and `build`. Tokens come from
   * environment variables, never from this file.
   */
  source: SourceConfig;
  /**
   * For a source other than `fs` on a running server (`next start`,
   * Vercel): refresh pages, the sidebar and search from the source at most
   * this often, in seconds. `false` refreshes only on a deploy and when
   * `POST /api/revalidate` is called (see the docs page on content sources).
   */
  revalidate: number | false;
};

export const contentConfig: ContentConfig = {
  source: { type: "fs" },
  // source: { type: "remote-mdx", url: "https://example.com/docs/folio.json" },
  // source: { type: "remote-mdx", git: "https://github.com/acme/handbook.git", dir: "docs" },
  // source: { type: "notion", page: "0123456789abcdef0123456789abcdef" }, // NOTION_TOKEN
  // source: { type: "obsidian", vault: "../my-vault" },
  // source: { type: "sanity", projectId: "abc123", dataset: "production" }, // SANITY_TOKEN (optional)
  revalidate: false,
};
