import { toString } from "mdast-util-to-string";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { findDependencies } from "./dependencies";
import { extractRegion, remarkInclude } from "./remark-include";
import { FIXTURES, PAGE, run } from "./test-utils";

describe("include", () => {
  it("extracts regions without the markers of nested ones", () => {
    const source = "a\n// #region one\n  x()\n  // #region two\n  y()\n  // #endregion\n// #endregion\nb";
    expect(extractRegion(source, "one")).toBe("x()\ny()");
    expect(extractRegion(source, "two")).toBe("y()");
    expect(extractRegion(source)).toBe("a\n  x()\n  y()\nb");
    expect(extractRegion(source, "missing")).toBeNull();
  });

  it("puts MDX files in the page, recursively, without front matter", () => {
    const { tree, file } = run("<include>./shared.mdx</include>", [remarkInclude]);
    expect(toString(tree)).toBe("Shared setup text.Nested heading");
    expect(file.data.includes).toEqual([
      path.join(FIXTURES, "shared.mdx"),
      path.join(FIXTURES, "nested.mdx"),
    ]);
  });

  it("puts code regions in a code block", () => {
    const { tree } = run("<include meta='title=\"setup.ts\"'>./sample.ts#setup</include>", [remarkInclude]);
    const code = tree.children[0];
    expect(code).toMatchObject({ type: "code", lang: "ts" });
    expect(code.type === "code" && code.value).toBe("export function setup() {\n  return 1;\n}");
  });

  it("fails on a missing file", () => {
    expect(() => run("<include>./nope.mdx</include>", [remarkInclude])).toThrow(/cannot read/);
  });

  it("finds dependencies before compiling", () => {
    expect(
      findDependencies('<include>./shared.mdx</include>\n<AutoTypeTable path="./sample.ts" name="X" />', PAGE)
    ).toEqual([
      path.join(FIXTURES, "shared.mdx"),
      path.join(FIXTURES, "nested.mdx"),
      path.join(FIXTURES, "sample.ts"),
    ]);
  });
});
