import { describe, expect, it } from "vitest";
import { iconKey, resolveIcons } from "./icons";
import { containsPath, getRoots, rootHref, sidebarItems, sidebarTree, trimNavTree } from "./nav-tree";
import type { NavFolder } from "./source/loader";
import { readGitDates, parseGitLog } from "./source/fs";
import { createLoader } from "./source/loader";
import { memorySource } from "./source/test-utils";
import { createRateLimiter } from "./feedback/rate-limit";

const loader = createLoader(
  memorySource({
    "index.mdx": "# Home",
    "meta.json": JSON.stringify({ pages: ["guides", "api", "about"] }),
    "about.mdx": "---\nicon: info\n---\n# About",
    "guides/meta.json": JSON.stringify({ title: "Guides", root: true, icon: "BookOpen" }),
    "guides/index.mdx": "# Guides",
    "guides/setup/meta.json": JSON.stringify({ title: "Set up" }),
    "guides/setup/install.mdx": "# Install",
    "api/meta.json": JSON.stringify({ title: "API", root: true }),
    "api/client.mdx": "# Client",
  })
);

describe("loader extras", () => {
  it("gives folders their path as id and pages their frontmatter icon", () => {
    const guides = loader.tree.find((i) => i.name === "guides");
    expect(guides).toMatchObject({ type: "folder", id: "guides", root: true, icon: "BookOpen" });
    expect(loader.tree.find((i) => i.name === "about")).toMatchObject({ icon: "info" });
  });

  it("builds breadcrumbs from folder titles, linking folders with an index", () => {
    expect(loader.getBreadcrumbs(["guides", "setup", "install"])).toEqual([
      { title: "Guides", href: "/docs/guides" },
      { title: "Set up" },
    ]);
    expect(loader.getBreadcrumbs(["guides"])).toEqual([]);
    expect(loader.getBreadcrumbs(["about"])).toEqual([]);
    expect(loader.getBreadcrumbs(["nope"])).toEqual([]);
  });
});

describe("root sections", () => {
  it("finds root folders and where they link", () => {
    const roots = getRoots(loader.tree);
    expect(roots.map((r) => r.name)).toEqual(["guides", "api"]);
    expect(roots.map(rootHref)).toEqual(["/docs/guides", "/docs/api/client"]);
  });

  it("shows the active section's pages, or everything outside the sections", () => {
    const inGuides = sidebarItems(loader.tree, "/docs/guides/setup/install");
    expect(inGuides.active?.name).toBe("guides");
    expect(inGuides.items.map((i) => i.name)).toEqual(["setup"]);

    const elsewhere = sidebarItems(loader.tree, "/docs/about");
    expect(elsewhere.active).toBeUndefined();
    expect(elsewhere.items.map((i) => i.name)).toEqual(["about"]);
  });

  it("matches nested pages", () => {
    const guides = getRoots(loader.tree)[0];
    expect(containsPath(guides, "/docs/guides/setup/install")).toBe(true);
    expect(containsPath(guides, "/docs/api/client")).toBe(false);
  });
});

describe("the sidebar the browser gets", () => {
  it("keeps what the sidebar shows and drops slug and order", () => {
    const tree = sidebarTree(loader.tree);
    const guides = tree.find((i) => i.name === "guides");
    expect(guides).toEqual({
      type: "folder",
      id: "guides",
      name: "guides",
      title: "Guides",
      href: "/docs/guides",
      root: true,
      icon: "BookOpen",
      children: [
        {
          type: "folder",
          id: "guides/setup",
          name: "setup",
          title: "Set up",
          children: [{ type: "page", name: "install", title: "Install", href: "/docs/guides/setup/install" }],
        },
      ],
    });
    expect(JSON.stringify(tree)).not.toMatch(/"(slug|order|hidden)"/);
    expect(sidebarItems(tree, "/docs/guides/setup/install").active?.name).toBe("guides");
  });

  it("keeps hidden pages, marked, so their section still opens", () => {
    const hidden = createLoader(
      memorySource({
        "meta.json": JSON.stringify({ pages: ["guides"] }),
        "guides/meta.json": JSON.stringify({ title: "Guides", root: true, secret: { hidden: true } }),
        "guides/a.mdx": "# A",
        "guides/secret.mdx": "# Secret",
      })
    );
    const tree = sidebarTree(hidden.tree);
    expect(JSON.stringify(tree)).toContain('"hidden":true');
    expect(sidebarItems(tree, "/docs/guides/secret").active?.name).toBe("guides");
  });
});

describe("trimming a large sidebar", () => {
  const files: Record<string, string> = {
    "index.mdx": "# Home",
    "meta.json": JSON.stringify({ pages: ["guides", "big", "about"] }),
    "about.mdx": "# About",
    "guides/meta.json": JSON.stringify({ title: "Guides", root: true }),
    "guides/start.mdx": "# Start",
  };
  for (let s = 0; s < 4; s++) {
    for (let p = 0; p < 30; p++) files[`big/s${s}/p${p}.mdx`] = `# Page ${s}-${p}`;
  }
  const big = createLoader(memorySource(files));
  const find = (items: typeof big.tree, name: string) => items.find((i) => i.name === name) as NavFolder;

  it("leaves a sidebar within the limit alone", () => {
    expect(trimNavTree(big.tree, 1000)).toEqual({ tree: big.tree, trimmed: false });
  });

  it("keeps the top levels and drops the pages of the largest folders", () => {
    const { tree, trimmed } = trimNavTree(big.tree, 20);
    expect(trimmed).toBe(true);
    expect(find(tree, "guides").children.map((i) => i.name)).toEqual(["start"]);
    const sections = find(tree, "big").children as NavFolder[];
    expect(sections.map((f) => f.name)).toEqual(["s0", "s1", "s2", "s3"]);
    expect(sections.every((f) => f.children.length === 0 && f.trimmed?.prefix === `/docs/big/${f.name}/`)).toBe(true);
    // The original is untouched.
    expect((find(big.tree, "big").children[0] as NavFolder).children).toHaveLength(30);
  });

  it("still finds the current page and the first link in a trimmed folder", () => {
    const { tree } = trimNavTree(big.tree, 20);
    const s1 = find(find(tree, "big").children, "s1");
    expect(containsPath(s1, "/docs/big/s1/p7")).toBe(true);
    expect(containsPath(s1, "/docs/big/s10/p7")).toBe(false);
    expect(containsPath(find(tree, "big"), "/docs/big/s1/p7")).toBe(true);
    expect(rootHref(s1)).toBe("/docs/big/s1/p0");
  });
});

describe("icons", () => {
  it("normalizes icon names and skips unknown ones", () => {
    expect(iconKey("book-open")).toBe("BookOpen");
    expect(iconKey("BookOpen")).toBe("BookOpen");
    const icons = resolveIcons(loader.tree, ["not-an-icon"]);
    expect(Object.keys(icons).sort()).toEqual(["BookOpen", "info"]);
  });
});

describe("git dates", () => {
  it("takes each file's newest commit", () => {
    const log = "\0 2026-03-02T10:00:00+00:00\n\na.mdx\nb.mdx\n\0 2026-01-01T00:00:00+00:00\n\na.mdx\nc.mdx\n";
    const dates = parseGitLog(log);
    expect(dates.get("a.mdx")?.toISOString()).toBe("2026-03-02T10:00:00.000Z");
    expect(dates.get("c.mdx")?.toISOString()).toBe("2026-01-01T00:00:00.000Z");
  });

  it("returns nothing outside a git checkout", () => {
    expect(readGitDates("/").size).toBe(0);
  });
});

describe("rate limiter", () => {
  it("allows `limit` hits per window per key", () => {
    const allow = createRateLimiter({ limit: 2, windowMs: 1000 });
    expect([allow("a", 0), allow("a", 10), allow("a", 20), allow("b", 20)]).toEqual([
      true,
      true,
      false,
      true,
    ]);
    expect(allow("a", 1000)).toBe(true);
  });
});
