import { describe, expect, it } from "vitest";
import { iconKey, resolveIcons } from "./icons";
import { containsPath, getRoots, rootHref, sidebarItems } from "./nav-tree";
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
