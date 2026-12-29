import { describe, expect, it } from "vitest";
import { audienceKey, canRead, normalizeAccess } from "./access";
import { createLoader } from "./loader";
import { memorySource } from "./test-utils";

describe("normalizeAccess", () => {
  it("reads public, signed-in and roles", () => {
    expect(normalizeAccess(undefined)).toBeUndefined();
    expect(normalizeAccess("public")).toBeUndefined();
    expect(normalizeAccess(" signed-in ")).toBe("signed-in");
    expect(normalizeAccess("staff")).toEqual(["staff"]);
    expect(normalizeAccess(["staff", "partners", "staff"])).toEqual(["staff", "partners"]);
    expect(normalizeAccess(["staff", "public"])).toBeUndefined();
    expect(normalizeAccess([])).toBeUndefined();
  });
});

describe("canRead", () => {
  const staff = { roles: ["staff"] };
  it("lets anyone read public pages and only signed-in readers the rest", () => {
    expect(canRead(undefined, null)).toBe(true);
    expect(canRead("signed-in", null)).toBe(false);
    expect(canRead("signed-in", { roles: [] })).toBe(true);
    expect(canRead(["staff"], { roles: [] })).toBe(false);
    expect(canRead(["staff", "partners"], staff)).toBe(true);
  });

  it("keys views by roles, in any order", () => {
    expect(audienceKey(null)).toBe("public");
    expect(audienceKey({ roles: ["b", "a", "a"] })).toBe(audienceKey({ roles: ["a", "b"] }));
  });
});

describe("access in the loader", () => {
  const source = memorySource({
    "index.mdx": "---\ntitle: Home\n---\n",
    "guide.mdx": "---\ntitle: Guide\n---\n",
    "wip.mdx": "---\ntitle: WIP\ndraft: true\n---\n",
    "internal/meta.json": JSON.stringify({ title: "Internal", access: "staff" }),
    "internal/index.mdx": "---\ntitle: Internal\n---\n",
    "internal/runbook.mdx": "---\ntitle: Runbook\n---\n",
    "internal/handbook.mdx": "---\ntitle: Handbook\naccess: signed-in\n---\n",
    "internal/open.mdx": "---\ntitle: Open\naccess: public\n---\n",
  });
  const slugs = (loader: ReturnType<typeof createLoader>) => loader.pages.map((p) => p.slug.join("/")).sort();

  it("inherits access from meta.json, a page's own value winning", () => {
    const all = createLoader(source);
    expect(all.getPage(["internal", "runbook"])?.access).toEqual(["staff"]);
    expect(all.getPage(["internal", "handbook"])?.access).toBe("signed-in");
    expect(all.getPage(["internal", "open"])?.access).toBeUndefined();
    expect(all.getPage(["guide"])?.access).toBeUndefined();
  });

  it("builds each reader's view", () => {
    expect(slugs(createLoader(source, { viewer: null }))).toEqual(["", "guide", "internal/open", "wip"]);
    expect(slugs(createLoader(source, { viewer: { roles: [] } }))).toEqual(["", "guide", "internal/handbook", "internal/open", "wip"]);
    expect(slugs(createLoader(source, { viewer: { roles: ["staff"] }, drafts: false }))).toEqual(
      ["", "guide", "internal", "internal/handbook", "internal/open", "internal/runbook"]
    );
  });

  it("keeps hidden pages out of the sidebar and the reading order", () => {
    const view = createLoader(source, { viewer: null, drafts: false });
    const internal = view.tree.find((item) => item.name === "internal");
    expect(internal?.type === "folder" && internal.href).toBeUndefined();
    expect(internal?.type === "folder" && internal.children.map((c) => c.name)).toEqual(["open"]);
    expect(view.flat.map((p) => p.href)).toEqual(["/docs/guide", "/docs/internal/open"]);
    expect(view.getPage(["wip"])).toBeNull();
  });

  it("drops a folder whose pages are all hidden", () => {
    const view = createLoader(
      memorySource({
        "index.mdx": "# Home",
        "private/meta.json": JSON.stringify({ access: ["staff"] }),
        "private/a.mdx": "# A",
      }),
      { viewer: null }
    );
    expect(view.tree.map((item) => item.name)).toEqual([]);
  });
});
