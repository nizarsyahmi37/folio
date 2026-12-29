import { parse } from "yaml";

/**
 * Splits a page into its YAML frontmatter and its content.
 *
 * Only YAML is read. Frontmatter in another language (`---js`, `---json`,
 * …) is refused rather than run: gray-matter, which Folio used before,
 * evaluated `---js` frontmatter as JavaScript.
 *
 * Matches gray-matter's results for YAML: the block must open the file
 * with `---` on its own line and close with `---` (or `...`); dates become
 * `Date` objects; the newline after the closing line is not part of the
 * content.
 */
export function splitFrontmatter(source: string, file = "page"): { data: Record<string, unknown>; content: string } {
  const text = source.charCodeAt(0) === 0xfeff ? source.slice(1) : source;
  const open = /^---([^\S\r\n]*[\w-]*)[^\S\r\n]*\r?\n/.exec(text);
  if (!open) return { data: {}, content: text };

  const language = open[1].trim().toLowerCase();
  if (language && language !== "yaml" && language !== "yml") {
    throw new Error(`${file}: frontmatter must be YAML, not ${language}`);
  }

  const rest = text.slice(open[0].length);
  const close = /^(?:---|\.\.\.)[^\S\r\n]*(?:\r?\n|$)/m.exec(rest);
  // No closing line: not frontmatter, the page starts with a horizontal rule.
  if (!close) return { data: {}, content: text };

  const yaml = rest.slice(0, close.index);
  let data: unknown;
  try {
    data = yaml.trim() ? parse(yaml, { customTags: ["timestamp"], merge: true, maxAliasCount: 100 }) : {};
  } catch (error) {
    throw new Error(`${file}: invalid frontmatter: ${(error as Error).message}`);
  }
  if (data === null || data === undefined) data = {};
  if (typeof data !== "object" || Array.isArray(data)) {
    throw new Error(`${file}: frontmatter must be a list of key: value pairs`);
  }
  return { data: data as Record<string, unknown>, content: rest.slice(close.index + close[0].length) };
}
