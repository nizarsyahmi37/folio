import remarkMath from "remark-math";
import { describe, expect, it } from "vitest";
import { remarkDiagrams } from "./remark-diagrams";
import { run } from "./test-utils";

describe("math", () => {
  it("notes whether the page has math", () => {
    expect(run("Energy $E = mc^2$.", [remarkMath, remarkDiagrams]).file.data.math).toBe(true);
    expect(run("No math.", [remarkMath, remarkDiagrams]).file.data.math).toBe(false);
  });

});
