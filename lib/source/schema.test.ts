import { describe, expect, it } from "vitest";
import { parseFrontmatter } from "./schema";

describe("parseFrontmatter", () => {
  it("accepts known fields and keeps unknown ones", () => {
    expect(
      parseFrontmatter(
        { title: "T", toc: false, full: true, draft: true, extra: 1 },
        "a.mdx"
      )
    ).toEqual({ title: "T", toc: false, full: true, draft: true, extra: 1 });
  });

  it("treats missing frontmatter as empty", () => {
    expect(parseFrontmatter(undefined, "a.mdx")).toEqual({});
  });

  it("names the file and every bad field", () => {
    expect(() =>
      parseFrontmatter({ title: 3, keywords: "a, b" }, "docs/a.mdx")
    ).toThrow(/Invalid frontmatter in docs\/a\.mdx:\n {2}- title: .*\n {2}- keywords: /);
  });
});
