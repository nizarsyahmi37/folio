import type { MdxRemoteOptions } from "./remote-mdx";
import type { NotionOptions } from "./notion";
import type { ObsidianOptions } from "./obsidian";
import type { SanityOptions } from "./sanity";

/**
 * Where the docs come from (lib/content-config.ts). `fs` reads content/docs
 * as it is; every other source is copied into `.folio-cache/content` by
 * `npm run sync:content`, which `dev` and `build` run first.
 */
export type SourceConfig =
  | { type: "fs" }
  | ({ type: "remote-mdx" } & MdxRemoteOptions)
  | ({ type: "notion" } & NotionOptions)
  | ({ type: "obsidian" } & ObsidianOptions)
  | ({ type: "sanity" } & SanityOptions);

/** One file of a pulled source: text (pages, meta.json) or base64 (images). */
export type PulledFile = {
  /** Path inside the docs, with `/`: `guides/setup.mdx`, `guides/diagram.png`. */
  path: string;
  text?: string;
  base64?: string;
  /** ISO date the file last changed, when the source knows it. */
  lastModified?: string;
};

/** What adapters get besides their options; tests pass their own `fetch`. */
export type PullContext = {
  fetch: typeof fetch;
  env: Record<string, string | undefined>;
  log: (message: string) => void;
};
