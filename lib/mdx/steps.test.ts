import { toString } from "mdast-util-to-string";
import { describe, expect, it } from "vitest";
import { remarkSteps } from "./remark-steps";
import { elements, run } from "./test-utils";

describe("steps", () => {
  it("wraps each heading section inside <Steps> in a <Step>", () => {
    const { tree } = run(
      "<Steps>\n\n### Install\n\nRun it.\n\n### Configure\n\nEdit it.\n\n</Steps>\n\n### Outside",
      [remarkSteps]
    );
    const steps = elements(tree, "Step");
    expect(steps.map((s) => toString(s))).toEqual(["InstallRun it.", "ConfigureEdit it."]);
    expect(tree.children.at(-1)?.type).toBe("heading");
  });
});
