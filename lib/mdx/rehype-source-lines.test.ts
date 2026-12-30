import { describe, expect, it } from "vitest";
import { compileMdx } from "./compile-code";

/** The `data-source-line` values in compiled MDX, in order. */
async function lines(source: string): Promise<number[]> {
  const { code } = await compileMdx(source, undefined, { sourceLines: true });
  return [...code.matchAll(/"data-source-line": "(\d+)"/g)].map((m) => Number(m[1]));
}

describe("source lines in the editor's preview", () => {
  it("marks code blocks, which the highlighter draws anew, and components at the top level", async () => {
    const source = [
      "# Title", // 1
      "",
      "```ts", // 3
      "const a = 1;",
      "```",
      "",
      "$$", // 7
      "x^2",
      "$$",
      "",
      '<Callout title="Note">', // 11
      "",
      "Inside.", // 13
      "",
      "</Callout>",
      "",
      "```js", // 17
      "b();",
      "```",
      "",
      "```npm", // 21: becomes a component
      "npm install folio",
      "```",
    ].join("\n");
    expect(await lines(source)).toEqual([1, 3, 11, 13, 17, 21]);
  }, 120_000);

  it("adds nothing outside the editor", async () => {
    const { code } = await compileMdx("# Title\n\n```ts\nx\n```\n", undefined);
    expect(code).not.toContain("data-source-line");
  }, 120_000);
});
