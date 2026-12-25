import { describe, expect, it } from "vitest";
import { createLoader } from "@/lib/source/loader";
import { memorySource } from "@/lib/source/test-utils";
import { buildLlmsFull, buildLlmsTxt, readingOrder } from "./llms";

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
