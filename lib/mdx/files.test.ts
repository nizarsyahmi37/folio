import { describe, expect, it } from "vitest";
import { parseFileTree, remarkFiles } from "./remark-files";
import { attrs, elements, run } from "./test-utils";

describe("files", () => {
  it("reads tree output", () => {
    const tree = parseFileTree("app/\n├── layout.tsx\n└── docs/\n    └── page.tsx\nREADME.md");
    expect(tree).toEqual([
      {
        name: "app",
        folder: true,
        children: [
          { name: "layout.tsx", folder: false, children: [] },
          { name: "docs", folder: true, children: [{ name: "page.tsx", folder: false, children: [] }] },
        ],
      },
      { name: "README.md", folder: false, children: [] },
    ]);
  });

  it("reads plain indentation and marks parents as folders", () => {
    const tree = parseFileTree("src\n  index.ts  # entry\n  lib/\n");
    expect(tree[0]).toMatchObject({ name: "src", folder: true });
    expect(tree[0].children.map((c) => [c.name, c.folder])).toEqual([
      ["index.ts", false],
      ["lib", true],
    ]);
  });

  it("turns ```files blocks into <Files>", () => {
    const { tree } = run("```files\na/\n  b.ts\n```", [remarkFiles]);
    expect(elements(tree).map((e) => e.name)).toEqual(["Files", "Folder", "File"]);
    expect(attrs(elements(tree, "Folder")[0])).toEqual({ name: "a", defaultOpen: null });
  });
});
