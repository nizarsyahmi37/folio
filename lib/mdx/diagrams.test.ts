import remarkMath from "remark-math";
import { describe, expect, it } from "vitest";
import { remarkDiagrams } from "./remark-diagrams";
import { attrs, elements, run } from "./test-utils";

describe("diagrams and math", () => {
  it("notes whether the page has math", () => {
    expect(run("Energy $E = mc^2$.", [remarkMath, remarkDiagrams]).file.data.math).toBe(true);
    expect(run("No math.", [remarkMath, remarkDiagrams]).file.data.math).toBe(false);
  });

  it("turns ```mermaid into <Mermaid>", () => {
    const { tree } = run("```mermaid\ngraph TD; A-->B\n```", [remarkMath, remarkDiagrams]);
    expect(attrs(elements(tree, "Mermaid")[0])).toEqual({ chart: "graph TD; A-->B" });
  });
});
