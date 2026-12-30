import type { Root } from "mdast";
import type { MdxJsxFlowElement, MdxJsxTextElement } from "mdast-util-mdx-jsx";
import { visit } from "unist-util-visit";

/**
 * Gives each `<Accordion>` without a `level` the heading level after the
 * heading above it: `h2` under the page title, `h3` under a `##` section.
 * Its title is a heading, so this keeps the outline from skipping a level
 * (WCAG 1.3.1).
 */
export function remarkAccordionLevel() {
  return (tree: Root) => {
    let depth = 1;
    visit(tree, (node) => {
      if (node.type === "heading") {
        depth = node.depth;
        return;
      }
      if (node.type !== "mdxJsxFlowElement" && node.type !== "mdxJsxTextElement") return;
      const el = node as MdxJsxFlowElement | MdxJsxTextElement;
      if (el.name !== "Accordion") return;
      if (el.attributes.some((attr) => attr.type === "mdxJsxAttribute" && attr.name === "level")) return;
      el.attributes.push({ type: "mdxJsxAttribute", name: "level", value: String(Math.min(depth + 1, 6)) });
    });
  };
}
