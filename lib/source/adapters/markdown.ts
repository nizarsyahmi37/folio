import type { Root } from "mdast";
import { slug } from "github-slugger";
import remarkDirective from "remark-directive";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkMdx from "remark-mdx";
import remarkStringify, { type Options } from "remark-stringify";
import { unified } from "unified";
import { stringify as yaml } from "yaml";

// Adapters build a Markdown syntax tree from what the source returns
// (Notion blocks, Sanity's portable text, an Obsidian note) and write it
// as MDX here. remark-mdx escapes `{`, `<` and the rest, so text from the
// source is always shown as text and never runs as code.

const OPTIONS: Options = {
  bullet: "-",
  emphasis: "_",
  fences: true,
  listItemIndent: "one",
  rule: "-",
  unsafe: [
    { character: "e", atBreak: true, after: "xport\\b" },
    { character: "i", atBreak: true, after: "mport\\b" },
  ],
};

const writer = unified().use(remarkStringify, OPTIONS).use(remarkGfm).use(remarkMath).use(remarkDirective).use(remarkMdx);

/** An MDX page: YAML frontmatter (undefined values left out) and the body. */
export function writePage(frontmatter: Record<string, unknown>, body: Root): string {
  const data = Object.fromEntries(Object.entries(frontmatter).filter(([, value]) => value !== undefined));
  const head = Object.keys(data).length ? `---\n${yaml(data, { aliasDuplicateObjects: false }).trimEnd()}\n---\n\n` : "";
  return head + writer.stringify(body).trimEnd() + "\n";
}

/** A file or folder name for a title: `Getting Started!` → `getting-started`. */
export function slugify(value: string): string {
  return slug(value).replace(/^-+|-+$/g, "") || "page";
}

/**
 * Gives each name in one folder a unique slug: `setup`, `setup-2`. `index`
 * and `meta` are kept for the folder's own page and meta.json.
 */
export function uniqueNames() {
  const used = new Map<string, Set<string>>();
  return (folder: string, name: string): string => {
    const names = used.get(folder) ?? new Set(["index", "meta"]);
    used.set(folder, names);
    let candidate = name;
    for (let i = 2; names.has(candidate); i++) candidate = `${name}-${i}`;
    names.add(candidate);
    return candidate;
  };
}

/** The extension for an image's content type or URL, or `null` when it is not an image Folio serves. */
export function imageExtension(contentType: string | null, url: string): string | null {
  const byType: Record<string, string> = {
    "image/png": ".png", "image/jpeg": ".jpg", "image/gif": ".gif", "image/webp": ".webp",
    "image/avif": ".avif", "image/svg+xml": ".svg",
  };
  const type = contentType?.split(";")[0].trim().toLowerCase();
  if (type && byType[type]) return byType[type];
  const match = /\.(png|jpe?g|gif|webp|avif|svg)(?:$|[?#])/i.exec(new URL(url).pathname);
  return match ? `.${match[1].toLowerCase().replace("jpeg", "jpg")}` : null;
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/**
 * Downloads an image into the docs, so pages do not depend on links that
 * expire (Notion's file URLs last an hour). `null` when it can't be fetched.
 */
export async function downloadImage(
  fetchImpl: typeof fetch,
  url: string,
  name: string
): Promise<{ file: string; base64: string } | null> {
  try {
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) return null;
    const ext = imageExtension(response.headers.get("content-type"), url);
    if (!ext) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > MAX_IMAGE_BYTES) return null;
    return { file: `${name}${ext}`, base64: Buffer.from(bytes).toString("base64") };
  } catch {
    return null;
  }
}

/** `a/b/page.mdx` and `a/img/x.png` → `./img/x.png`, `../c/x.png`. */
export function relativeTo(page: string, file: string): string {
  const from = page.split("/").slice(0, -1);
  const to = file.split("/");
  let common = 0;
  while (common < from.length && common < to.length - 1 && from[common] === to[common]) common++;
  const up = from.length - common;
  return (up ? "../".repeat(up) : "./") + to.slice(common).map(encodeURIComponent).join("/");
}
