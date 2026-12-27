/**
 * A content source lists and reads the files behind the docs: pages
 * (`.md` / `.mdx`) and `meta.json` files. Paths are relative to the source
 * root and always use `/`, e.g. `guides/setup.mdx`.
 *
 * The file system is the built-in source; a CMS or remote source only has
 * to implement this interface.
 */
export interface ContentSource {
  /** Every page and meta file, in any order. */
  list(): SourceFile[];
  /** Raw file contents, or `null` when the file does not exist. */
  read(path: string): string | null;
  /** Where the file lives, for error messages and tooling. */
  locate(path: string): string;
  /** When the file last changed, when the source knows it. */
  lastModified?(path: string): Date | undefined;
  /** The file's path in the underlying source, when this source maps paths (translations). */
  resolve?(path: string): string;
  /** The language the file is written in, for sources with translations. */
  languageOf?(path: string): string;
}

export type SourceFile = {
  path: string;
  type: "page" | "meta";
};

export const PAGE_EXTENSIONS = [".mdx", ".md"] as const;

export function isPagePath(path: string): boolean {
  return PAGE_EXTENSIONS.some((ext) => path.endsWith(ext));
}

export function isMetaPath(path: string): boolean {
  return path === "meta.json" || path.endsWith("/meta.json");
}

/** A translated meta file, `meta.fr.json` (see lib/source/i18n.ts). */
export function isTranslatedMetaPath(path: string): boolean {
  return /(^|\/)meta\.[a-z]{2,3}(-[A-Za-z0-9]{2,8})*\.json$/.test(path);
}
