import { afterEach, describe, expect, it, vi } from "vitest";
import { algoliaConfig, algoliaRecords, createAlgoliaSearch } from "./algolia";
import type { SearchIndex } from "./types";

const index: SearchIndex = {
  version: 1,
  pages: [{ href: "/docs/setup", title: "Setup", intro: "Install Folio.", sections: [["node", "Node.js", "Use Node 20 or later."]] }],
};

afterEach(() => vi.unstubAllGlobals());

describe("algoliaConfig", () => {
  it("is off unless all three variables are set and well formed", () => {
    expect(algoliaConfig({})).toBeNull();
    expect(algoliaConfig({ NEXT_PUBLIC_ALGOLIA_APP_ID: "ABC123", NEXT_PUBLIC_ALGOLIA_SEARCH_KEY: "k" })).toBeNull();
    expect(
      algoliaConfig({ NEXT_PUBLIC_ALGOLIA_APP_ID: "abc.evil.com/", NEXT_PUBLIC_ALGOLIA_SEARCH_KEY: "k", NEXT_PUBLIC_ALGOLIA_INDEX: "docs" })
    ).toBeNull();
    expect(
      algoliaConfig({ NEXT_PUBLIC_ALGOLIA_APP_ID: " ABC123 ", NEXT_PUBLIC_ALGOLIA_SEARCH_KEY: "key", NEXT_PUBLIC_ALGOLIA_INDEX: "docs" })
    ).toEqual({ appId: "ABC123", searchKey: "key", indexName: "docs" });
  });
});

describe("algoliaRecords", () => {
  it("writes one record per page intro and section, keyed by language", () => {
    expect(algoliaRecords(index, "fr")).toEqual([
      { objectID: "fr:/docs/setup", lang: "fr", href: "/docs/setup", anchor: "", page: "Setup", heading: "", content: "Install Folio." },
      {
        objectID: "fr:/docs/setup#node",
        lang: "fr",
        href: "/docs/setup",
        anchor: "node",
        page: "Setup",
        heading: "Node.js",
        content: "Use Node 20 or later.",
      },
    ]);
  });
});

describe("createAlgoliaSearch", () => {
  it("queries the index for the page's language and maps hits to results", async () => {
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () =>
      Response.json({ hits: algoliaRecords(index, "en").slice(1) })
    );
    vi.stubGlobal("fetch", fetchMock);
    const search = createAlgoliaSearch({ appId: "ABC123", searchKey: "key", indexName: "my docs" }, "en");
    const results = await search.query(" node ", { limit: 5 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://ABC123-dsn.algolia.net/1/indexes/my%20docs/query");
    expect(new Headers(init.headers).get("X-Algolia-API-Key")).toBe("key");
    expect(JSON.parse(String(init.body))).toEqual({ query: "node", hitsPerPage: 5, filters: 'lang:"en"' });
    expect(results).toEqual([
      {
        id: "en:/docs/setup#node",
        url: "/docs/setup#node",
        pageUrl: "/docs/setup",
        page: "Setup",
        heading: "Node.js",
        excerpt: "Use Node 20 or later.",
      },
    ]);
    expect(await search.query("  ")).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("fails on an error status, so the dialog can say search is unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 403 })));
    await expect(createAlgoliaSearch({ appId: "ABC123", searchKey: "k", indexName: "d" }, "en").query("x")).rejects.toThrow("403");
  });
});
