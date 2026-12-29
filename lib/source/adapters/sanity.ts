import type { List, ListItem, PhrasingContent, Root, RootContent } from "mdast";
import { checkSnapshotPath } from "../snapshot";
import { downloadImage, relativeTo, slugify, writePage } from "./markdown";
import type { PulledFile, PullContext } from "./types";

/**
 * Documents from a Sanity dataset, queried with GROQ. Each needs a `slug`
 * (`guides/setup`, or `index` for the docs home) and a portable text
 * `body`; `title`, `description`, `order`, `icon` and `access` are used
 * when present.
 */
export type SanityOptions = {
  projectId: string;
  dataset: string;
  /** Sanity API version, a date. Default `2025-02-19`. */
  apiVersion?: string;
  /** GROQ query returning the documents (see `DEFAULT_QUERY`). */
  query?: string;
  /**
   * Environment variable with a read token, for private datasets and
   * drafts. Default `SANITY_TOKEN`.
   */
  tokenEnv?: string;
  /**
   * Add documents that are not published yet as draft pages, shown in
   * development and draft mode only. Needs a token. Default true.
   */
  drafts?: boolean;
};

export const DEFAULT_QUERY = `*[_type == "doc" && defined(slug.current)]{
  _id, _updatedAt, title, description, order, icon, access, "slug": slug.current, body
}`;

type Span = { _type: "span"; text: string; marks?: string[] };
type MarkDef = { _key: string; _type: string; href?: string };
export type PortableBlock = {
  _type: string;
  _key?: string;
  style?: string;
  listItem?: "bullet" | "number" | string;
  level?: number;
  children?: (Span | { _type: string; [key: string]: unknown })[];
  markDefs?: MarkDef[];
  [key: string]: unknown;
};

type SanityDoc = {
  _id: string;
  _updatedAt?: string;
  slug: string;
  title?: string;
  description?: string;
  order?: number;
  icon?: string;
  access?: string | string[];
  body?: PortableBlock[];
};

/** The CDN URL of an image asset reference: `image-<id>-<w>x<h>-<ext>`. */
export function imageUrl(ref: string, projectId: string, dataset: string): string | null {
  const match = /^image-([a-zA-Z0-9]+)-(\d+x\d+)-([a-z0-9]+)$/.exec(ref);
  return match ? `https://cdn.sanity.io/images/${projectId}/${dataset}/${match[1]}-${match[2]}.${match[3]}` : null;
}

function spans(block: PortableBlock): PhrasingContent[] {
  const defs = new Map((block.markDefs ?? []).map((def) => [def._key, def]));
  return (block.children ?? []).flatMap((child): PhrasingContent[] => {
    if (child._type !== "span") return [];
    const span = child as Span;
    const marks = span.marks ?? [];
    let node: PhrasingContent = marks.includes("code") ? { type: "inlineCode", value: span.text } : { type: "text", value: span.text };
    if (marks.includes("strike-through")) node = { type: "delete", children: [node] };
    if (marks.includes("em")) node = { type: "emphasis", children: [node] };
    if (marks.includes("strong")) node = { type: "strong", children: [node] };
    for (const mark of marks) {
      const href = defs.get(mark)?.href;
      if (href && (/^(https?:|mailto:)/i.test(href) || href.startsWith("/"))) node = { type: "link", url: href, children: [node] };
    }
    return [node];
  });
}

export type PortableConverter = { image: (block: PortableBlock) => Promise<string | null> };

/** Portable text → Markdown nodes. */
export async function portableToMdast(blocks: PortableBlock[], convert: PortableConverter): Promise<RootContent[]> {
  const out: RootContent[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (block._type === "block" && block.listItem) {
      // Consecutive list items make one list; `level` nests them.
      const root: List = { type: "list", ordered: block.listItem === "number", spread: false, children: [] };
      const stack: { level: number; list: List }[] = [{ level: block.level ?? 1, list: root }];
      for (; i < blocks.length && blocks[i]._type === "block" && blocks[i].listItem; i++) {
        const item = blocks[i];
        const level = item.level ?? 1;
        while (stack.length > 1 && level < stack[stack.length - 1].level) stack.pop();
        let top = stack[stack.length - 1];
        if (level > top.level) {
          const parent = top.list.children[top.list.children.length - 1];
          if (parent) {
            const list: List = { type: "list", ordered: item.listItem === "number", spread: false, children: [] };
            parent.children.push(list);
            stack.push((top = { level, list }));
          }
        }
        const li: ListItem = { type: "listItem", spread: false, children: [{ type: "paragraph", children: spans(item) }] };
        top.list.children.push(li);
      }
      i--;
      out.push(root);
      continue;
    }
    if (block._type === "block") {
      const children = spans(block);
      const style = block.style ?? "normal";
      const heading = /^h([1-6])$/.exec(style);
      if (heading) out.push({ type: "heading", depth: Math.max(2, Number(heading[1])) as 2 | 3 | 4 | 5 | 6, children });
      else if (style === "blockquote") out.push({ type: "blockquote", children: [{ type: "paragraph", children }] });
      else if (children.length) out.push({ type: "paragraph", children });
      continue;
    }
    if (block._type === "image") {
      const src = await convert.image(block);
      if (src) out.push({ type: "paragraph", children: [{ type: "image", url: src, alt: typeof block.alt === "string" ? block.alt : "" }] });
      continue;
    }
    if (block._type === "code" && typeof block.code === "string") {
      out.push({ type: "code", lang: typeof block.language === "string" ? block.language : null, value: block.code });
      continue;
    }
    // Other custom types have no Markdown form.
  }
  return out;
}

/** `guides/Setup Guide` → `guides/setup-guide`; `index`, `/` and `` → the home page. */
export function slugPath(slug: string): string[] {
  const parts = slug.split("/").map((part) => part.trim()).filter(Boolean).map(slugify);
  return parts.length === 1 && parts[0] === "index" ? [] : parts;
}

export async function pullSanity(options: SanityOptions, ctx: PullContext): Promise<PulledFile[]> {
  if (!/^[a-z0-9-]+$/i.test(options.projectId) || !/^[a-z0-9_-]+$/i.test(options.dataset)) {
    throw new Error("sanity: projectId and dataset may only use letters, digits, - and _");
  }
  const token = ctx.env[options.tokenEnv ?? "SANITY_TOKEN"] || undefined;
  const drafts = (options.drafts ?? true) && Boolean(token);
  const version = options.apiVersion ?? "2025-02-19";
  const url = new URL(`https://${options.projectId}.api.sanity.io/v${version}/data/query/${options.dataset}`);
  url.searchParams.set("query", options.query ?? DEFAULT_QUERY);
  // `raw` returns drafts (`drafts.<id>`) next to the published documents.
  url.searchParams.set("perspective", drafts ? "raw" : "published");
  const response = await ctx.fetch(url, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`sanity: the query answered HTTP ${response.status}`);
  const { result } = (await response.json()) as { result?: SanityDoc[] };
  if (!Array.isArray(result)) throw new Error("sanity: the query must return a list of documents");

  // A published document wins over its draft; drafts without one become draft pages.
  const byId = new Map<string, { doc: SanityDoc; draft: boolean }>();
  for (const doc of result) {
    if (typeof doc?.slug !== "string") continue;
    const draft = doc._id.startsWith("drafts.");
    const id = draft ? doc._id.slice("drafts.".length) : doc._id;
    if (!draft || !byId.has(id)) byId.set(id, { doc, draft });
  }

  const docs = [...byId.values()].map((entry) => ({ ...entry, parts: slugPath(entry.doc.slug) }));
  const prefixes = new Set(docs.flatMap(({ parts }) => parts.slice(0, -1).map((_, i) => parts.slice(0, i + 1).join("/"))));
  const files: PulledFile[] = [];
  const seen = new Set<string>();
  const metas = new Map<string, Record<string, { order: number }>>();

  for (const { doc, draft, parts } of docs) {
    const key = parts.join("/");
    // A page with pages under it is its folder's index.
    const file = checkSnapshotPath(!parts.length ? "index.mdx" : prefixes.has(key) ? `${key}/index.mdx` : `${key}.mdx`);
    if (seen.has(file)) {
      ctx.log(`sanity: skipped ${doc._id}, another document has the slug ${doc.slug}`);
      continue;
    }
    seen.add(file);
    let count = 0;
    const base = file.replace(/\.mdx$/, "");
    const body: Root = {
      type: "root",
      children: await portableToMdast(doc.body ?? [], {
        image: async (block) => {
          const ref = (block.asset as { _ref?: string } | undefined)?._ref;
          const src = ref ? imageUrl(ref, options.projectId, options.dataset) : null;
          const image = src ? await downloadImage(ctx.fetch, src, `${base}-${++count}`) : null;
          if (!image) return null;
          files.push({ path: image.file, base64: image.base64, lastModified: doc._updatedAt });
          return relativeTo(file, image.file);
        },
      }),
    };
    const frontmatter = {
      title: doc.title,
      description: doc.description,
      icon: doc.icon,
      access: doc.access,
      draft: draft || undefined,
    };
    files.push({ path: file, text: writePage(frontmatter, body), lastModified: doc._updatedAt });
    if (typeof doc.order === "number" && parts.length) {
      const folder = parts.slice(0, -1).join("/");
      const meta = metas.get(folder) ?? {};
      meta[parts[parts.length - 1]] = { order: doc.order };
      metas.set(folder, meta);
    }
  }
  for (const [folder, meta] of metas) files.push({ path: folder ? `${folder}/meta.json` : "meta.json", text: JSON.stringify(meta, null, 2) + "\n" });
  ctx.log(`sanity: ${seen.size} documents${drafts ? " (drafts included)" : ""}`);
  return files;
}
