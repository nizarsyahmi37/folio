import type { Root, RootContent } from "mdast";
import type { MdxJsxFlowElement } from "mdast-util-mdx-jsx";
import { visit } from "unist-util-visit";
import { jsxElement } from "./jsx";

/**
 * Inside `<Steps>`, each heading starts a `<Step>` that runs to the next
 * heading of the same level, so a list of steps can be written as plain
 * `### Step title` sections. Children that are already `<Step>` are kept.
 */
export function remarkSteps() {
  return (tree: Root) => {
    visit(tree, "mdxJsxFlowElement", (node: MdxJsxFlowElement) => {
      if (node.name !== "Steps") return;
      const children = node.children as RootContent[];
      const depth = children.find((child) => child.type === "heading")?.depth;
      if (depth === undefined) return;

      const out: RootContent[] = [];
      let step: MdxJsxFlowElement | null = null;
      for (const child of children) {
        if (child.type === "heading" && child.depth === depth) {
          step = jsxElement("Step", {}, [child]);
          out.push(step);
        } else if (step) {
          step.children.push(child as never);
        } else {
          out.push(child);
        }
      }
      node.children = out as never;
    });
  };
}
