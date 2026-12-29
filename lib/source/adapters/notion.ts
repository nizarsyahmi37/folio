import type { BlockContent, List, ListItem, PhrasingContent, Root, RootContent, Table, TableRow } from "mdast";
import { jsxElement } from "@/lib/mdx/jsx";
import { downloadImage, relativeTo, slugify, uniqueNames, writePage } from "./markdown";
import type { PulledFile, PullContext } from "./types";

/**
 * A Notion page and the pages under it. The top page becomes the docs home;
 * each child page a page, and a child page with pages of its own a folder.
 * Share the page with an internal integration and set its token in
 * `NOTION_TOKEN` (https://developers.notion.com/docs/create-a-notion-integration).
 */
export type NotionOptions = {
  /** The top page: its id, or its URL. */
  page: string;
  /** Environment variable with the integration token. Default `NOTION_TOKEN`. */
  tokenEnv?: string;
};

const API = "https://api.notion.com/v1";
const NOTION_VERSION = "2022-06-28";

type RichText = {
  type: "text" | "mention" | "equation";
  plain_text: string;
  href?: string | null;
  annotations?: { bold?: boolean; italic?: boolean; strikethrough?: boolean; code?: boolean };
  equation?: { expression: string };
  mention?: { type: string; page?: { id: string } };
};

export type NotionBlock = {
  id: string;
  type: string;
  has_children?: boolean;
  children?: NotionBlock[];
  [type: string]: unknown;
};

/** `https://www.notion.so/Title-0123…` or a dashed id → the 32-character id. */
export function notionId(value: string): string {
  const hex = value.split(/[?#]/)[0].replace(/-/g, "").match(/[0-9a-f]{32}(?=[^0-9a-f]*$)/i);
  if (!hex) throw new Error(`notion: ${value} is not a page id or URL`);
  return hex[0].toLowerCase();
}

type Client = (path: string) => Promise<unknown>;

function client(token: string, ctx: PullContext): Client {
  return async function request(path, attempt = 0): Promise<unknown> {
    const response = await ctx.fetch(`${API}${path}`, {
      headers: { authorization: `Bearer ${token}`, "notion-version": NOTION_VERSION },
      signal: AbortSignal.timeout(30_000),
    });
    // Notion allows about three requests a second.
    if (response.status === 429 && attempt < 5) {
      const wait = Number(response.headers.get("retry-after") ?? 1);
      await new Promise((resolve) => setTimeout(resolve, Math.min(Math.max(wait, 1), 30) * 1000));
      return (request as (p: string, a: number) => Promise<unknown>)(path, attempt + 1);
    }
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      throw new Error(`notion: ${path} answered HTTP ${response.status}${body?.message ? `: ${body.message}` : ""}`);
    }
    return response.json();
  } as Client;
}

/** A block's children, every page of them, with nested children filled in (not child pages). */
async function children(request: Client, id: string): Promise<NotionBlock[]> {
  const blocks: NotionBlock[] = [];
  let cursor: string | undefined;
  do {
    const page = (await request(`/blocks/${id}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ""}`)) as {
      results: NotionBlock[];
      has_more: boolean;
      next_cursor: string | null;
    };
    blocks.push(...page.results);
    cursor = page.has_more && page.next_cursor ? page.next_cursor : undefined;
  } while (cursor);
  for (const block of blocks) {
    if (block.has_children && block.type !== "child_page" && block.type !== "child_database") {
      block.children = await children(request, block.id);
    }
  }
  return blocks;
}

function titleOf(page: { properties?: Record<string, { type: string; title?: RichText[] }> }): string {
  const property = Object.values(page.properties ?? {}).find((p) => p.type === "title");
  return (property?.title ?? []).map((t) => t.plain_text).join("").trim() || "Untitled";
}

/** Turns Notion blocks into Markdown, given where pages and images go. */
export type NotionConverter = {
  /** The docs URL of a Notion page, when it is part of the docs. */
  hrefOf: (pageId: string) => string | undefined;
  /** Stores an image, returning its path relative to the page. */
  image: (url: string) => Promise<string | null>;
};

export function richText(items: RichText[] = [], convert?: Pick<NotionConverter, "hrefOf">): PhrasingContent[] {
  return items.flatMap((item): PhrasingContent[] => {
    if (item.type === "equation" && item.equation) return [{ type: "inlineMath", value: item.equation.expression }];
    const a = item.annotations ?? {};
    let node: PhrasingContent = a.code ? { type: "inlineCode", value: item.plain_text } : { type: "text", value: item.plain_text };
    if (a.strikethrough) node = { type: "delete", children: [node] };
    if (a.italic) node = { type: "emphasis", children: [node] };
    if (a.bold) node = { type: "strong", children: [node] };
    const pageId = item.mention?.type === "page" ? item.mention.page?.id : undefined;
    let href = pageId ? convert?.hrefOf(notionId(pageId)) : item.href ?? undefined;
    // Links to other pages of the docs.
    if (href && /notion\.so\/|^\/[0-9a-f]{32}/i.test(href)) {
      try {
        href = convert?.hrefOf(notionId(href)) ?? href;
      } catch {
        // Not a page link.
      }
    }
    if (href && (/^(https?:|mailto:)/i.test(href) || href.startsWith("/"))) node = { type: "link", url: href, children: [node] };
    return [node];
  });
}

const plain = (items: RichText[] = []) => items.map((t) => t.plain_text).join("");

const CODE_LANGUAGES: Record<string, string> = { "plain text": "text", "c++": "cpp", "c#": "csharp", shell: "sh" };

function calloutType(block: NotionBlock): string {
  const icon = (block.callout as { icon?: { emoji?: string } } | undefined)?.icon?.emoji ?? "";
  if (/⚠|🚧/u.test(icon)) return "warning";
  if (/❗|🛑|⛔|🚨/u.test(icon)) return "danger";
  if (/💡|✨/u.test(icon)) return "tip";
  return "note";
}

export async function blocksToMdast(blocks: NotionBlock[], convert: NotionConverter): Promise<RootContent[]> {
  const out: RootContent[] = [];
  const text = (block: NotionBlock) => richText((block[block.type] as { rich_text?: RichText[] })?.rich_text, convert);
  const nested = (block: NotionBlock) => blocksToMdast(block.children ?? [], convert);

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    const data = (block[block.type] ?? {}) as Record<string, unknown>;
    switch (block.type) {
      case "paragraph": {
        const children = text(block);
        if (children.length) out.push({ type: "paragraph", children });
        out.push(...(await nested(block)));
        break;
      }
      case "heading_1":
      case "heading_2":
      case "heading_3": {
        // The page title is the only `#`.
        const depth = (Number(block.type.slice(-1)) + 1) as 2 | 3 | 4;
        out.push({ type: "heading", depth, children: text(block) });
        out.push(...(await nested(block)));
        break;
      }
      case "bulleted_list_item":
      case "numbered_list_item":
      case "to_do": {
        const ordered = block.type === "numbered_list_item";
        const list: List = { type: "list", ordered, spread: false, children: [] };
        for (; i < blocks.length && blocks[i].type === block.type; i++) {
          const item = blocks[i];
          const itemData = (item[item.type] ?? {}) as { checked?: boolean };
          const li: ListItem = {
            type: "listItem",
            spread: false,
            children: [{ type: "paragraph", children: text(item) }, ...((await nested(item)) as BlockContent[])],
          };
          if (item.type === "to_do") li.checked = itemData.checked === true;
          list.children.push(li);
        }
        i--;
        out.push(list);
        break;
      }
      case "toggle": {
        const items: RootContent[] = [];
        for (; i < blocks.length && blocks[i].type === "toggle"; i++) {
          items.push(jsxElement("Accordion", { title: plain((blocks[i].toggle as { rich_text?: RichText[] }).rich_text) || "Details" }, await nested(blocks[i])));
        }
        i--;
        out.push(jsxElement("Accordions", { type: "multiple" }, items));
        break;
      }
      case "quote":
        out.push({ type: "blockquote", children: [{ type: "paragraph", children: text(block) }, ...((await nested(block)) as BlockContent[])] });
        break;
      case "callout":
        out.push({
          type: "containerDirective",
          name: calloutType(block),
          attributes: {},
          children: [{ type: "paragraph", children: text(block) }, ...((await nested(block)) as BlockContent[])],
        } as RootContent);
        break;
      case "code": {
        const language = String(data.language ?? "text").toLowerCase();
        out.push({ type: "code", lang: CODE_LANGUAGES[language] ?? language.replace(/\s+/g, "-"), value: plain(data.rich_text as RichText[]) });
        break;
      }
      case "equation":
        out.push({ type: "math", value: String(data.expression ?? "") });
        break;
      case "divider":
        out.push({ type: "thematicBreak" });
        break;
      case "image": {
        const file = data as { type?: string; file?: { url: string }; external?: { url: string }; caption?: RichText[] };
        const url = file.type === "file" ? file.file?.url : file.external?.url;
        const alt = plain(file.caption);
        const src = url ? await convert.image(url) : null;
        if (src) out.push({ type: "paragraph", children: [{ type: "image", url: src, alt }] });
        else if (url) out.push({ type: "paragraph", children: [{ type: "link", url, children: [{ type: "text", value: alt || url }] }] });
        break;
      }
      case "bookmark":
      case "embed":
      case "link_preview":
      case "video":
      case "file":
      case "pdf": {
        const value = data as { url?: string; type?: string; file?: { url: string }; external?: { url: string }; caption?: RichText[] };
        // Notion's own file links expire after an hour, so only lasting URLs are kept.
        const url = value.url ?? value.external?.url;
        if (url && /^https?:/.test(url)) {
          out.push({ type: "paragraph", children: [{ type: "link", url, children: [{ type: "text", value: plain(value.caption) || url }] }] });
        }
        break;
      }
      case "table": {
        const rows = (block.children ?? []).filter((row) => row.type === "table_row");
        if (!rows.length) break;
        const table: Table = {
          type: "table",
          children: rows.map((row): TableRow => ({
            type: "tableRow",
            children: ((row.table_row as { cells: RichText[][] }).cells ?? []).map((cell) => ({ type: "tableCell", children: richText(cell, convert) })),
          })),
        };
        out.push(table);
        break;
      }
      case "column_list":
      case "column":
      case "synced_block":
        out.push(...(await nested(block)));
        break;
      // Child pages are pages of their own; the rest has no Markdown form.
      default:
        break;
    }
  }
  return out;
}

type PageNode = { id: string; title: string; edited: string; blocks: NotionBlock[]; children: PageNode[] };

async function readPage(request: Client, id: string, seen: Set<string>): Promise<PageNode> {
  seen.add(id);
  const page = (await request(`/pages/${id}`)) as { last_edited_time: string; properties?: Record<string, { type: string; title?: RichText[] }> };
  const blocks = await children(request, id);
  const subpages: PageNode[] = [];
  for (const block of blocks) {
    const childId = block.id.replace(/-/g, "");
    if (block.type === "child_page" && !seen.has(childId)) subpages.push(await readPage(request, childId, seen));
  }
  return { id, title: titleOf(page), edited: page.last_edited_time, blocks, children: subpages };
}

export async function pullNotion(options: NotionOptions, ctx: PullContext): Promise<PulledFile[]> {
  const token = ctx.env[options.tokenEnv ?? "NOTION_TOKEN"];
  if (!token) throw new Error(`notion: set ${options.tokenEnv ?? "NOTION_TOKEN"} to the integration's token`);
  const request = client(token, ctx);
  const root = await readPage(request, notionId(options.page), new Set());

  // Where each page goes: the top page is index.mdx, a page with child pages a folder.
  const names = uniqueNames();
  const placed: { node: PageNode; file: string; href: string; order: number }[] = [];
  const hrefs = new Map<string, string>();
  const place = (node: PageNode, folder: string[], order: number) => {
    const isFolder = node.children.length > 0;
    const name = folder.length === 0 && placed.length === 0 ? "" : names(folder.join("/"), slugify(node.title));
    const dir = name ? [...folder, name] : folder;
    const file = isFolder || !name ? [...dir, "index.mdx"].join("/") : [...folder, `${name}.mdx`].join("/");
    const href = `/docs${dir.length ? `/${dir.join("/")}` : ""}`;
    placed.push({ node, file, href, order });
    hrefs.set(node.id, href);
    node.children.forEach((child, i) => place(child, isFolder || !name ? dir : folder, i + 1));
  };
  place(root, [], 0);

  const files: PulledFile[] = [];
  const metas = new Map<string, Record<string, { title: string; order: number }>>();
  for (const { node, file, order } of placed) {
    let count = 0;
    const base = file.replace(/\.mdx$/, "");
    const convert: NotionConverter = {
      hrefOf: (id) => hrefs.get(id),
      image: async (url) => {
        const image = await downloadImage(ctx.fetch, url, `${base}-${++count}`);
        if (!image) return null;
        files.push({ path: image.file, base64: image.base64, lastModified: node.edited });
        return relativeTo(file, image.file);
      },
    };
    const body: Root = { type: "root", children: await blocksToMdast(node.blocks, convert) };
    files.push({ path: file, text: writePage({ title: node.title }, body), lastModified: node.edited });
    // Sidebar order follows Notion's.
    if (node !== root) {
      const parts = file.split("/");
      const isIndex = parts[parts.length - 1] === "index.mdx";
      const entry = isIndex ? parts[parts.length - 2] : parts[parts.length - 1].replace(/\.mdx$/, "");
      const folder = parts.slice(0, isIndex ? -2 : -1).join("/");
      const meta = metas.get(folder) ?? {};
      meta[entry] = { title: node.title, order };
      metas.set(folder, meta);
    }
  }
  for (const [folder, meta] of metas) files.push({ path: folder ? `${folder}/meta.json` : "meta.json", text: JSON.stringify(meta, null, 2) + "\n" });
  ctx.log(`notion: ${placed.length} pages`);
  return files;
}
