import { toString } from "mdast-util-to-string";
import remarkDirective from "remark-directive";
import { describe, expect, it } from "vitest";
import { remarkAdmonition } from "./remark-admonition";
import { attrs, elements, run } from "./test-utils";

describe("admonitions", () => {
  const admonitions = [remarkDirective, remarkAdmonition];

  it("turns GitHub alerts into callouts", () => {
    const { tree } = run("> [!WARNING]\n> Back up first.\n\n> [!caution]\n> Gone for good.", admonitions);
    const callouts = elements(tree, "Callout");
    expect(callouts.map(attrs)).toEqual([{ type: "warning" }, { type: "danger" }]);
    expect(toString(callouts[0])).toBe("Back up first.");
  });

  it("keeps ordinary block quotes and unknown alert names", () => {
    const { tree } = run("> Just a quote.\n\n> [!SHRUG]\n> Hm.", admonitions);
    expect(elements(tree, "Callout")).toEqual([]);
    expect(tree.children.map((c) => c.type)).toEqual(["blockquote", "blockquote"]);
  });

  it("turns ::: directives into callouts, with a title from the label", () => {
    const { tree } = run(":::tip[Faster builds]\nTurn on caching.\n:::\n\n:::note\nPlain.\n:::", admonitions);
    const callouts = elements(tree, "Callout");
    expect(callouts.map(attrs)).toEqual([{ type: "tip", title: "Faster builds" }, { type: "info" }]);
    expect(toString(callouts[0])).toBe("Turn on caching.");
  });

  it("leaves text that only looks like a directive alone", () => {
    const { tree } = run("Meet at 10:30, see note:this and a:b.", admonitions);
    expect(toString(tree)).toBe("Meet at 10:30, see note:this and a:b.");
  });
});
