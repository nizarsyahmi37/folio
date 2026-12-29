import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { beforeAll, describe, expect, it } from "vitest";
import { getDocs } from "@/lib/docs";
import { createDocsMcpServer, findPage } from "./docs-server";

const client = new Client({ name: "test", version: "1.0.0" });

beforeAll(async () => {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await createDocsMcpServer({ name: "Folio", baseUrl: "https://docs.test" }).connect(serverSide);
  await client.connect(clientSide);
});

const textOf = (result: Awaited<ReturnType<typeof client.callTool>>) =>
  (result.content as { type: string; text: string }[]).map((c) => c.text).join("");

describe("findPage", () => {
  it("accepts paths, slugs, .md URLs and full URLs", () => {
    const pages = getDocs().pages;
    for (const input of ["/docs/getting-started", "docs/getting-started", "getting-started", "/docs/getting-started.md", "https://x.test/docs/getting-started/"]) {
      expect(findPage(pages, input)?.href).toBe("/docs/getting-started");
    }
    expect(findPage(pages, "/docs")?.href).toBe("/docs");
    expect(findPage(pages, "/docs/nope")).toBeNull();
  });
});

describe("docs MCP server", () => {
  it("offers read-only tools", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(["get_page", "list_pages", "search_docs"]);
    expect(tools.every((t) => t.annotations?.readOnlyHint)).toBe(true);
  });

  it("lists pages in reading order", async () => {
    const text = textOf(await client.callTool({ name: "list_pages", arguments: {} }));
    expect(text.startsWith("- /docs (Introduction)")).toBe(true);
    expect(text).toContain("- /docs/getting-started (Getting started): Create a site, add pages and control the sidebar.");
  });

  it("searches and returns sections with absolute links", async () => {
    const text = textOf(await client.callTool({ name: "search_docs", arguments: { query: "meta.json sidebar" } }));
    expect(text).toMatch(/^## .+\nhttps:\/\/docs\.test\/docs/);
    // The first search builds the index from every page, which is slow while other test files run.
  }, 30_000);

  it("reads a page as Markdown, and reports missing pages", async () => {
    const page = await client.callTool({ name: "get_page", arguments: { path: "/docs/getting-started" } });
    expect(textOf(page)).toMatch(/^# Getting started\n\nSource: https:\/\/docs\.test\/docs\/getting-started/);
    const missing = await client.callTool({ name: "get_page", arguments: { path: "/docs/nope" } });
    expect(missing.isError).toBe(true);
  });
});
