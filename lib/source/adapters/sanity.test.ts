import { describe, expect, it } from "vitest";
import { pullSource } from ".";
import { imageUrl, slugPath } from "./sanity";

const span = (text: string, marks: string[] = []) => ({ _type: "span", text, marks });

describe("sanity", () => {
  it("builds image URLs and page paths", () => {
    expect(imageUrl("image-abc123-800x600-png", "proj", "production")).toBe("https://cdn.sanity.io/images/proj/production/abc123-800x600.png");
    expect(imageUrl("file-abc-pdf", "proj", "production")).toBeNull();
    expect(slugPath("Guides/Setup Guide")).toEqual(["guides", "setup-guide"]);
    expect(slugPath("index")).toEqual([]);
    expect(slugPath("/")).toEqual([]);
  });

  it("writes published documents, and drafts that are not published yet as drafts", async () => {
    const requests: string[] = [];
    const fakeFetch = (async (input: string | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      requests.push(url.toString());
      if (url.host === "cdn.sanity.io") return new Response(new Uint8Array([9]), { headers: { "content-type": "image/png" } });
      expect((init?.headers as Record<string, string>).authorization).toBe("Bearer sk");
      expect(url.searchParams.get("perspective")).toBe("raw");
      return Response.json({
        result: [
          { _id: "drafts.home", slug: "index", title: "Draft home", body: [] },
          {
            _id: "home",
            _updatedAt: "2024-07-01T00:00:00Z",
            slug: "index",
            title: "Home",
            body: [
              { _type: "block", style: "h1", children: [span("Hello")] },
              {
                _type: "block",
                style: "normal",
                markDefs: [{ _key: "l1", _type: "link", href: "https://example.com" }],
                children: [span("Bold", ["strong"]), span(" and "), span("a link", ["l1"]), span(" {x}")],
              },
              { _type: "block", listItem: "number", level: 1, children: [span("First")] },
              { _type: "block", listItem: "number", level: 2, children: [span("Inner")] },
              { _type: "block", listItem: "number", level: 1, children: [span("Second")] },
              { _type: "image", alt: "Chart", asset: { _ref: "image-abc-10x10-png" } },
              { _type: "code", language: "ts", code: "const a = 1;" },
            ],
          },
          { _id: "guide", slug: "guides", title: "Guides", order: 2, body: [] },
          { _id: "setup", slug: "guides/setup", title: "Setup", access: "staff", body: [] },
          { _id: "drafts.new", slug: "new", title: "New", body: [] },
        ],
      });
    }) as typeof fetch;

    const files = await pullSource({ type: "sanity", projectId: "proj", dataset: "production" }, { env: { SANITY_TOKEN: "sk" }, fetch: fakeFetch });
    const byPath = Object.fromEntries(files.map((f) => [f.path, f]));
    expect(Object.keys(byPath).sort()).toEqual(["guides/index.mdx", "guides/setup.mdx", "index-1.png", "index.mdx", "meta.json", "new.mdx"]);
    const home = byPath["index.mdx"].text!;
    expect(home).toContain("title: Home");
    expect(home).toContain("## Hello");
    expect(home).toContain("**Bold** and [a link](https://example.com) \\{x}");
    expect(home).toContain("1. First\n   1. Inner\n2. Second");
    expect(home).toContain("![Chart](./index-1.png)");
    expect(home).toContain("```ts\nconst a = 1;\n```");
    expect(byPath["new.mdx"].text).toContain("draft: true");
    expect(byPath["guides/setup.mdx"].text).toContain("access: staff");
    expect(JSON.parse(byPath["meta.json"].text!)).toEqual({ guides: { order: 2 } });
    expect(requests[0]).toContain("https://proj.api.sanity.io/v2025-02-19/data/query/production?query=");
  });

  it("asks for published documents only without a token", async () => {
    const fakeFetch = (async (input: string | URL) => {
      expect(new URL(String(input)).searchParams.get("perspective")).toBe("published");
      return Response.json({ result: [] });
    }) as typeof fetch;
    await expect(pullSource({ type: "sanity", projectId: "proj", dataset: "production" }, { env: {}, fetch: fakeFetch })).resolves.toEqual([]);
  });

  it("refuses odd project ids", async () => {
    await expect(pullSource({ type: "sanity", projectId: "x.evil.com/", dataset: "d" }, { env: {} })).rejects.toThrow(/projectId/);
  });
});
