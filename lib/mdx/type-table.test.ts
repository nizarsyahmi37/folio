import path from "node:path";
import { describe, expect, it } from "vitest";
import { literalProp } from "./literal";
import { remarkAutoTypeTable } from "./remark-auto-type-table";
import { attrs, elements, FIXTURES, run } from "./test-utils";
import { readTypeTable } from "./type-table";

describe("type tables", () => {
  it("reads an interface with the TypeScript compiler", () => {
    expect(readTypeTable(path.join(FIXTURES, "sample.ts"), "ButtonProps")).toEqual({
      size: { type: '"sm" | "md" | "lg"', description: "How big the button is.", default: '"md"' },
      label: { type: "string", description: "Text on the button.", required: true },
      text: { type: "string", deprecated: true },
    });
  }, 30_000);

  it("replaces <AutoTypeTable> with a <TypeTable>", () => {
    const { tree } = run('<AutoTypeTable path="./sample.ts" name="ButtonProps" />', [remarkAutoTypeTable]);
    const table = elements(tree, "TypeTable")[0];
    expect(Object.keys(literalProp(attrs(table).type as string, {}))).toEqual(["size", "label", "text"]);
  }, 30_000);
});
