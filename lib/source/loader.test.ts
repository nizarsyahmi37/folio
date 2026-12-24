import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { FileSystemSource } from "./fs";
import { createLoader, pathToSlug, type NavItem } from "./loader";
import { memorySource } from "./test-utils";

const FIXTURE = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "__fixtures__/docs"
);
const docs = createLoader(new FileSystemSource(FIXTURE));

const names = (items: NavItem[]) => items.map((i) => i.name);
const folder = (items: NavItem[], name: string) => {
  const item = items.find((i) => i.name === name);
  if (item?.type !== "folder") throw new Error(`${name} is not a folder`);
  return item;
};

describe("pathToSlug", () => {
  it("drops the extension and a trailing index", () => {
    expect(pathToSlug("guides/setup.mdx")).toEqual(["guides", "setup"]);
    expect(pathToSlug("guides/index.md")).toEqual(["guides"]);
    expect(pathToSlug("index.mdx")).toEqual([]);
  });
});

describe("pages", () => {
  it("lists every page once, with index files mapped to their folder", () => {
    expect(docs.pages.map((p) => p.slug.join("/")).sort()).toEqual(
      [
        "",
        "alpha",
        "drafts/wip",
        "guides",
        "guides/advanced",
        "guides/setup",
        "intro",
        "reference/api",
        "secret",
        "zeta",
      ].sort()
    );
  });

  it("loads the root index with its frontmatter", () => {
    const page = docs.getPage([]);
    expect(page).toMatchObject({
      href: "/docs",
      path: "index.mdx",
      frontmatter: { title: "Home", lang: "en" },
    });
    expect(page?.content).toContain("# Welcome");
  });

  it("loads .md files and humanizes a missing title", () => {
    const page = docs.getPage(["intro"]);
    expect(page?.path).toBe("intro.md");
    expect(page?.frontmatter.title).toBe("Intro");
  });

  it("resolves a folder slug to its index page", () => {
    expect(docs.getPage(["guides"])).toMatchObject({
      path: "guides/index.mdx",
      frontmatter: { title: "Guides overview" },
    });
  });

  it("keeps typed and custom frontmatter fields", () => {
    expect(docs.getPage(["alpha"])?.frontmatter).toMatchObject({
      ads: false,
      keywords: ["one", "two"],
      custom: "kept",
    });
  });

  it("records when the file last changed", () => {
    expect(docs.getPage(["alpha"])?.lastModified).toBeInstanceOf(Date);
  });

  it("returns null for unknown slugs and folders without an index", () => {
    expect(docs.getPage(["nope"])).toBeNull();
    expect(docs.getPage(["guides", "nope"])).toBeNull();
    expect(docs.getPage(["reference"])).toBeNull();
  });

  it("never reads outside the content folder", () => {
    expect(docs.getPage(["..", "loader"])).toBeNull();
    expect(docs.getPage(["..", "..", "..", "package"])).toBeNull();
  });

  it("prefers x.mdx over x.md over x/index.mdx", () => {
    const loader = createLoader(
      memorySource({
        "a.md": "# md",
        "a.mdx": "# mdx",
        "a/index.mdx": "# index",
        "b/index.md": "# index md",
        "b/index.mdx": "# index mdx",
      })
    );
    expect(loader.getPage(["a"])?.path).toBe("a.mdx");
    expect(loader.getPage(["b"])?.path).toBe("b/index.mdx");
  });
});

describe("tree", () => {
  it("orders by meta.json order, then title", () => {
    expect(names(docs.tree)).toEqual([
      "intro",
      "guides",
      "alpha",
      // "API reference", from reference/meta.json
      "reference",
      "drafts",
      "secret",
      "zeta",
    ]);
  });

  it("takes folder titles from the parent entry, then the folder's own meta.json", () => {
    expect(folder(docs.tree, "guides").title).toBe("Guides");
    expect(folder(docs.tree, "reference").title).toBe("API reference");
  });

  it("links folders only when they have an index page", () => {
    expect(folder(docs.tree, "guides").href).toBe("/docs/guides");
    expect(folder(docs.tree, "reference").href).toBeUndefined();
  });

  it("applies string entries as titles and reads defaultOpen", () => {
    const guides = folder(docs.tree, "guides");
    expect(guides.defaultOpen).toBe(true);
    expect(guides.children.map((c) => [c.name, c.title])).toEqual([
      ["advanced", "Advanced"],
      ["setup", "Setting up"],
    ]);
  });

  it("keeps hidden items flagged and ignores entries with no file", () => {
    expect(docs.tree.find((i) => i.name === "secret")?.hidden).toBe(true);
    expect(docs.tree.find((i) => i.name === "drafts")?.hidden).toBe(true);
    expect(docs.tree.find((i) => i.name === "ghost")).toBeUndefined();
  });
});

describe("pages ordering in meta.json", () => {
  const loader = createLoader(
    memorySource({
      "meta.json": JSON.stringify({
        pages: [
          "start",
          "---Guides---",
          "...",
          "---",
          "[GitHub](https://github.com/x/y)",
          "[Home](/)",
          "missing",
        ],
      }),
      "start.mdx": "",
      "b.mdx": "",
      "a.mdx": "",
      "api/meta.json": JSON.stringify({
        title: "API",
        root: true,
        pages: ["second", "first"],
      }),
      "api/first.mdx": "",
      "api/second.mdx": "",
      "api/unlisted.mdx": "",
    }),
  );

  it("places listed items, separators, the rest and links in order", () => {
    expect(
      loader.tree.map((i) =>
        i.type === "separator" ? `--${i.title}--` : i.type === "link" ? `[${i.title}]` : i.name
      )
    ).toEqual(["start", "--Guides--", "a", "api", "b", "----", "[GitHub]", "[Home]"]);
  });

  it("marks external links", () => {
    const links = loader.tree.filter((i) => i.type === "link");
    expect(links.map((l) => [l.href, l.external])).toEqual([
      ["https://github.com/x/y", true],
      ["/", false],
    ]);
  });

  it("leaves out unlisted children when there is no rest marker", () => {
    const api = folder(loader.tree, "api");
    expect(api).toMatchObject({ title: "API", root: true });
    expect(names(api.children)).toEqual(["second", "first"]);
    // Still a page, just not in the sidebar.
    expect(loader.getPage(["api", "unlisted"])).not.toBeNull();
  });

  it("skips separators and links in reading order", () => {
    expect(loader.flat.map((p) => p.href)).toEqual([
      "/docs/start",
      "/docs/a",
      "/docs/api/second",
      "/docs/api/first",
      "/docs/b",
    ]);
  });
});

describe("reading order", () => {
  it("drops hidden pages but keeps visible children of hidden folders", () => {
    expect(docs.flat.map((p) => p.href)).toEqual([
      "/docs/intro",
      "/docs/guides",
      "/docs/guides/advanced",
      "/docs/guides/setup",
      "/docs/alpha",
      "/docs/reference/api",
      "/docs/drafts/wip",
      "/docs/zeta",
    ]);
  });

  it("returns neighbours, with none past either end", () => {
    const { prev, next } = docs.getAdjacent(["alpha"]);
    expect(prev?.href).toBe("/docs/guides/setup");
    expect(next?.href).toBe("/docs/reference/api");
    expect(docs.getAdjacent(["intro"]).prev).toBeNull();
    expect(docs.getAdjacent(["zeta"]).next).toBeNull();
  });

  it("returns nothing for pages outside the reading order", () => {
    expect(docs.getAdjacent(["secret"])).toEqual({ prev: null, next: null });
  });
});

describe("errors", () => {
  it("names the file and field for invalid frontmatter", () => {
    expect(() =>
      createLoader(memorySource({ "bad.mdx": "---\nads: maybe\n---\n" }))
    ).toThrow(/memory:bad\.mdx[\s\S]*ads:/);
  });

  it("names the file for invalid meta.json", () => {
    expect(() =>
      createLoader(memorySource({ "x/meta.json": "{ nope" }))
    ).toThrow(/Invalid JSON in memory:x\/meta\.json/);
  });
});
