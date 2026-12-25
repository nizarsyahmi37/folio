import { describe, expect, it } from "vitest";
import { literalProp } from "./literal";
import { remarkLiteralProps } from "./remark-literal-props";
import { attrs, elements, run } from "./test-utils";

describe("literal props", () => {
  it("keeps data expressions as text and drops the rest", () => {
    const { tree } = run(
      '<Tabs items={["a", "b"]} defaultIndex={-1} label={"x"} type={{ a: { type: `string` } }} other={foo} />',
      [remarkLiteralProps]
    );
    const node = elements(tree, "Tabs")[0];
    const values = attrs(node);
    expect(values.items).toBe('["a","b"]');
    expect(values.defaultIndex).toBe("-1");
    expect(values.label).toBe("x");
    expect(literalProp(values.type as string, {})).toEqual({ a: { type: "string" } });
    expect(typeof values.other).toBe("object");
  });
});
