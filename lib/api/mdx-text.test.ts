import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { describe, expect, it } from "vitest";
import { cell, mdxBlock, mdxCode, mdxInline, mdxText } from "./mdx-text";

/** Parses the MDX and fails on any expression, JSX or import/export in it. */
function safe(mdx: string) {
  const tree = unified().use(remarkParse).use(remarkMdx).parse(mdx);
  const kinds: string[] = [];
  visit(tree, (node) => {
    if (/^mdx/.test(node.type)) kinds.push(node.type);
  });
  expect(kinds).toEqual([]);
  return tree;
}

describe("mdx-text", () => {
  it("keeps braces, tags and import/export lines as text", () => {
    const evil = "Use {process.exit(1)} and <script>alert(1)</script>.\n\nexport const x = process.exit(1)\n\nimport fs from 'fs'";
    const out = mdxBlock(evil);
    safe(out);
    expect(out).not.toMatch(/^export /m);
  });

  it("keeps Markdown formatting in descriptions", () => {
    expect(mdxBlock("Some **bold** and `code {x}`.")).toBe("Some **bold** and `code {x}`.");
    expect(mdxInline("A *b*\nc.")).toBe("A _b_ c.");
  });

  it("escapes literal text", () => {
    expect(mdxText("# Not a heading {x}")).toBe("\\# Not a heading \\{x}");
    safe(`# ${mdxText("Get <Note> {id}")}`);
  });

  it("writes code spans around backticks, and escapes pipes for tables", () => {
    expect(mdxCode("GET /a")).toBe("`GET /a`");
    expect(mdxCode("a`b")).toBe("``a`b``");
    expect(mdxCode("`a")).toBe("`` `a ``");
    expect(cell("a | b")).toBe("a \\| b");
  });
});
