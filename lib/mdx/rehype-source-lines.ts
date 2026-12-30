import type { Element, ElementContent, Root, RootContent } from "hast";
import type { PluggableList } from "unified";
import { SKIP, visit } from "unist-util-visit";

const BLOCKS = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote", "pre", "table", "tr", "img", "hr", "figure", "dl"]);

function isMath(pre: Element): boolean {
  const code = pre.children[0];
  if (code?.type !== "element") return false;
  const className = code.properties.className;
  return Array.isArray(className) && className.includes("math-display");
}

/**
 * For the editor's preview only: `plugins` with steps around them that mark
 * what the page is drawn from with its source line (`data-source-line`), so
 * a double-click can find it.
 *
 * - HTML blocks (paragraphs, headings, lists, tables) are marked directly.
 * - Code blocks are drawn anew by the highlighter, which drops where they
 *   came from: their lines are noted before it runs and put back after, in order.
 * - Components at the top level get a wrapper that adds no box
 *   (`display: contents`). Components themselves get no extra props.
 */
export function withSourceLines(plugins: PluggableList): PluggableList {
  const codeLines: (number | undefined)[] = [];

  const before = () => (tree: Root) => {
    codeLines.length = 0;
    visit(tree, "element", (node: Element) => {
      if (node.tagName !== "pre") return;
      // Display math is drawn by KaTeX, not the highlighter.
      if (!isMath(node)) codeLines.push(node.position?.start.line);
      return SKIP;
    });
  };

  const after = () => (tree: Root) => {
    let next = 0;
    visit(tree, (node, index, parent) => {
      if (node.type === "element") {
        if (node.tagName === "pre") {
          const line = node.position?.start.line ?? codeLines[next];
          next++;
          if (line) node.properties = { ...node.properties, dataSourceLine: line };
          // Its lines and popups are part of it.
          return SKIP;
        }
        const line = node.position?.start.line;
        if (line && BLOCKS.has(node.tagName)) node.properties = { ...node.properties, dataSourceLine: line };
        return;
      }
      if (node.type === "mdxJsxFlowElement" && parent?.type === "root" && index !== undefined && node.position) {
        const wrapper: Element = {
          type: "element",
          tagName: "div",
          properties: { dataSourceLine: node.position.start.line, style: "display:contents" },
          children: [node as ElementContent],
        };
        (parent.children as RootContent[])[index] = wrapper;
        // Inside it, mark what can be marked.
        return [SKIP, index];
      }
    });
  };

  return [before, ...plugins, after];
}
