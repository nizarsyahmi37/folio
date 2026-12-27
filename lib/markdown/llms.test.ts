import { describe, expect, it } from "vitest";
import { createLoader } from "@/lib/source/loader";
import { memorySource } from "@/lib/source/test-utils";
import { buildLlmsFull, buildLlmsTxt, markdownFileSlug, markdownHref, pageSlugFromMarkdown, readingOrder } from "./llms";

const docs = createLoader(
  memorySource({
    "index.mdx": "---\ntitle: Home\ndescription: Start here.\n---\n\nWelcome.",
    "meta.json": JSON.stringify({ index: { order: 1 }, guides: { title: "Guides", order: 2 } }),
    "guides/index.mdx": "---\ntitle: Guides\n---\n\nAll guides.",
    "guides/setup.mdx": "---\ntitle: Setup\ndescription: Install it.\n---\n\n# Setup\n\nRun it.",
    "guides/deep/more.mdx": "---\ntitle: More\n---\n\nMore.",
    "guides/wip.mdx": "---\ntitle: WIP\ndraft: true\n---\n\nNot yet.",
  })
);
const site = { name: "Test", description: "Docs for tests.", baseUrl: "https://docs.test" };

describe("buildLlmsTxt", () => {
  it("lists pages by section with links to their Markdown, without drafts", () => {
    expect(buildLlmsTxt(docs.tree, docs.pages, site)).toBe(
      [
        "# Test",
        "> Docs for tests.",
        "Every page is also available as Markdown: add `.md` to its URL, or ask for `text/markdown` in the `Accept` header. All pages in one file: https://docs.test/llms-full.txt",
        "## Docs\n\n- [Home](https://docs.test/docs.md): Start here.",
        "## Guides\n\n- [Guides](https://docs.test/docs/guides.md)\n- Deep\n  - [More](https://docs.test/docs/guides/deep/more.md)\n- [Setup](https://docs.test/docs/guides/setup.md): Install it.",
      ].join("\n\n") + "\n"
    );
  });
});

describe("buildLlmsFull", () => {
  it("joins every page's Markdown in reading order", async () => {
    const full = await buildLlmsFull(readingOrder(docs.flat, docs.pages), "https://docs.test");
    expect(full.indexOf("# Home")).toBeLessThan(full.indexOf("# Setup"));
    expect(full).toContain("# Setup\n\nSource: https://docs.test/docs/guides/setup\n\n> Install it.\n\nRun it.\n");
    expect(full).not.toContain("WIP");
  });
});

describe("Markdown paths", () => {
  it("adds .md to the page URL, or points at the exported file", () => {
    expect(markdownHref("/docs", false)).toBe("/docs.md");
    expect(markdownHref("/docs/a/b", false)).toBe("/docs/a/b.md");
    expect(markdownHref("/docs", true)).toBe("/llms.md/index.md");
    expect(markdownHref("/docs/a/b", true)).toBe("/llms.md/a/b.md");
  });

  it("maps page slugs to exported file names and back", () => {
    for (const slug of [[], ["a"], ["a", "b"], ["index", "x"]]) {
      expect(pageSlugFromMarkdown(markdownFileSlug(slug))).toEqual(slug);
    }
    expect(markdownFileSlug([])).toEqual(["index.md"]);
    expect(markdownFileSlug(["a", "b"])).toEqual(["a", "b.md"]);
    // A slug without .md (a request rewritten by the proxy) is kept.
    expect(pageSlugFromMarkdown(["a", "b"])).toEqual(["a", "b"]);
  });
});
