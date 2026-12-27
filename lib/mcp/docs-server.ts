import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { getDocs } from "@/lib/docs";
import { getPageMarkdown, publicPages, readingOrder } from "@/lib/markdown/llms";
import { getServerSearch } from "@/lib/search/server";
import type { DocPage } from "@/lib/source/loader";

type Options = { name: string; baseUrl: string };

/** `/docs/a`, `docs/a`, `a`, `/docs/a.md` or a full URL → the page. */
export function findPage(pages: DocPage[], input: string): DocPage | null {
  let path = input.trim();
  try {
    path = new URL(path).pathname;
  } catch {
    // Not a URL; a path or slug.
  }
  path = path.replace(/\.md$/, "").replace(/\/+$/, "").replace(/^\/+/, "");
  // `en/docs/a` when every language has a prefix.
  path = path.replace(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*\/(?=docs(\/|$))/, "");
  if (path === "docs") path = "";
  else if (path.startsWith("docs/")) path = path.slice("docs/".length);
  return publicPages(pages).find((page) => page.slug.join("/") === path) ?? null;
}

const text = (value: string) => ({ content: [{ type: "text" as const, text: value }] });
const readOnly = { readOnlyHint: true, openWorldHint: false };

/**
 * An MCP server for the docs: list the pages, search them and read one as
 * Markdown. One is created per request (the endpoint is stateless).
 */
export function createDocsMcpServer({ name, baseUrl }: Options): McpServer {
  const server = new McpServer({ name: `${name} docs`, version: "1.0.0" });

  server.registerTool(
    "list_pages",
    {
      title: "List pages",
      description: `Every page of the ${name} docs, in reading order, with its path, title and description.`,
      annotations: readOnly,
    },
    async () => {
      const { flat, pages } = getDocs();
      const lines = readingOrder(flat, pages).map((page) => {
        const description = page.frontmatter.description ? `: ${page.frontmatter.description}` : "";
        return `- ${page.href} (${page.frontmatter.title})${description}`;
      });
      return text(lines.join("\n"));
    }
  );

  server.registerTool(
    "search_docs",
    {
      title: "Search the docs",
      description: `Full-text search across the ${name} docs. Returns matching sections with links and the text under each heading. Read a whole page with get_page.`,
      inputSchema: {
        query: z.string().min(1).max(200).describe("Words to search for"),
        limit: z.number().int().min(1).max(20).optional().describe("Most results to return (default 8)"),
      },
      annotations: readOnly,
    },
    async ({ query, limit }) => {
      const results = await getServerSearch().query(query, limit ?? 8);
      if (results.length === 0) return text(`No results for "${query}".`);
      const blocks = results.map((r) => {
        const title = r.heading ? `${r.page} › ${r.heading}` : r.page;
        return `## ${title}\n${baseUrl}${r.url}\n\n${r.content}`;
      });
      return text(blocks.join("\n\n"));
    }
  );

  server.registerTool(
    "get_page",
    {
      title: "Read a page",
      description: `One page of the ${name} docs as Markdown. Pass its path from list_pages or search_docs, such as /docs/getting-started.`,
      inputSchema: {
        path: z.string().min(1).max(300).describe("Page path, e.g. /docs/getting-started"),
      },
      annotations: readOnly,
    },
    async ({ path }) => {
      const page = findPage(getDocs().pages, path);
      if (!page) {
        return { ...text(`No page at ${path}. Use list_pages to see the pages.`), isError: true };
      }
      return text(await getPageMarkdown(page, baseUrl, { withUrl: true }));
    }
  );

  return server;
}
