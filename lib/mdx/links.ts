import type { Root } from "mdast";
import type { MdxJsxFlowElement, MdxJsxTextElement } from "mdast-util-mdx-jsx";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { VFile } from "vfile";
import { remarkPlugins } from "./pipeline";

export type PageLink = { url: string; line?: number };
export type PageLinks = {
  /** Every heading id and `id` attribute: what `#anchors` can point at. */
  ids: Set<string>;
  links: PageLink[];
};

const LINK_ATTRIBUTES = new Set(["href"]);

/** Links and anchor targets of one page, after includes and other plugins. */
export function collectLinks(source: string, path?: string): PageLinks {
  const processor = unified().use(remarkParse).use(remarkMdx).use(remarkPlugins);
  const file = new VFile({ value: source, path });
  const tree = processor.runSync(processor.parse(file), file) as Root;
  const ids = new Set<string>();
  const links: PageLink[] = [];

  visit(tree, (node) => {
    const line = node.position?.start.line;
    if (node.type === "link" || node.type === "definition") {
      links.push({ url: node.url, line });
    }
    if (node.type === "heading") {
      const id = (node.data?.hProperties as { id?: unknown } | undefined)?.id;
      if (typeof id === "string") ids.add(id);
    }
    if (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") {
      for (const attr of (node as MdxJsxFlowElement | MdxJsxTextElement).attributes) {
        if (attr.type !== "mdxJsxAttribute" || typeof attr.value !== "string") continue;
        if (attr.name === "id") ids.add(attr.value);
        if (LINK_ATTRIBUTES.has(attr.name)) links.push({ url: attr.value, line });
      }
    }
  });
  return { ids, links };
}

export type LinkProblem = { page: string; line?: number; url: string; reason: string };

/**
 * Checks internal links: the path must be a docs page or another known
 * route, and a `#anchor` must exist on the page it points at. External
 * links (any `scheme:`) are left to `checkExternal`.
 */
export function validateLinks(
  pages: { href: string; filePath: string; links: PageLinks }[],
  routes: Set<string>
): LinkProblem[] {
  const byHref = new Map(pages.map((p) => [p.href, p]));
  const problems: LinkProblem[] = [];

  for (const page of pages) {
    for (const { url, line } of page.links.links) {
      if (/^[a-z][a-z\d+.-]*:/i.test(url) || url.startsWith("//")) continue;
      const [rawPath, hash] = splitHash(url);
      const target = rawPath === "" ? page.href : resolvePath(rawPath, page.href);
      const report = (reason: string) => problems.push({ page: page.filePath, line, url, reason });

      const targetPage = byHref.get(target);
      if (!targetPage) {
        if (!routes.has(target)) report(`no page at ${target}`);
        else if (hash) report(`cannot check #${hash} on ${target}`);
        continue;
      }
      if (hash && !targetPage.links.ids.has(hash)) report(`no #${hash} on ${target}`);
    }
  }
  return problems;
}

function splitHash(url: string): [string, string | undefined] {
  const clean = url.split("?")[0];
  const i = clean.indexOf("#");
  if (i === -1) return [clean, undefined];
  let hash = clean.slice(i + 1);
  try {
    hash = decodeURIComponent(hash);
  } catch {
    // Keep it as written.
  }
  return [clean.slice(0, i), hash || undefined];
}

/** `../setup` from `/docs/guides/intro` → `/docs/setup`. Trailing slashes dropped. */
export function resolvePath(href: string, from: string): string {
  const base = href.startsWith("/") ? [] : from.split("/").filter(Boolean).slice(0, -1);
  for (const part of href.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") base.pop();
    else base.push(part);
  }
  return "/" + base.join("/");
}

/** External URLs that do not answer with a success status. */
export async function checkExternal(urls: string[], timeout = 10_000) {
  const failed: { url: string; reason: string }[] = [];
  await Promise.all(
    [...new Set(urls)].map(async (url) => {
      try {
        let response = await fetch(url, { method: "HEAD", redirect: "follow", signal: AbortSignal.timeout(timeout) });
        // Some servers refuse HEAD.
        if (response.status === 405 || response.status === 403) {
          response = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(timeout) });
        }
        if (!response.ok) failed.push({ url, reason: `HTTP ${response.status}` });
      } catch (error) {
        failed.push({ url, reason: error instanceof Error ? error.message : String(error) });
      }
    })
  );
  return failed;
}
