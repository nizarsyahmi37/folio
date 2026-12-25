import { describe, expect, it } from "vitest";
import { remarkTsToJs, tsToJs } from "./remark-ts-to-js";
import { attrs, elements, run } from "./test-utils";

describe("TS to JS", () => {
  it("strips types and keeps blank lines", () => {
    expect(tsToJs("const a: number = 1;\n\nexport function f(x: string): void {}\n")).toBe(
      "const a = 1;\n\nexport function f(x) { }"
    );
  });

  it("turns ```ts ts2js into a TypeScript / JavaScript group", () => {
    const { tree } = run("```ts ts2js\nlet a: number = 1;\n```", [remarkTsToJs]);
    const group = elements(tree, "CodeGroup")[0];
    expect(attrs(group)).toEqual({ groupId: "language" });
    expect(group.children.map((c) => c.type === "code" && [c.lang, c.meta])).toEqual([
      ["ts", 'title="TypeScript"'],
      ["js", 'title="JavaScript"'],
    ]);
  });
});
