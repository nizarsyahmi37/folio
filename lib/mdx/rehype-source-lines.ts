import type { Element, Root } from "hast";
import { visit } from "unist-util-visit";

const BLOCKS = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote", "pre", "table", "tr", "img", "hr", "figure", "dl"]);

/**
 * For the editor's preview only: marks block elements with the source line
 * they came from (`data-source-line`), so a double-click can find it.
 * Components get no extra props; only HTML elements are marked.
 */
export function rehypeSourceLines() {
  return (tree: Root) => {
    visit(tree, "element", (node: Element) => {
      const line = node.position?.start.line;
      if (line && BLOCKS.has(node.tagName)) node.properties = { ...node.properties, dataSourceLine: line };
    });
  };
}
