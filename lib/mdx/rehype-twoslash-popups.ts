import type { Element, Root } from "hast";
import { visit } from "unist-util-visit";

const BLOCK = new Set(["div", "pre", "p", "ul", "ol", "li"]);

// Shiki writes `class` as a string; other hast tools use `className`.
function classes(node: Element): string[] {
  const value = node.properties.className ?? node.properties.class;
  if (Array.isArray(value)) return value.map(String);
  return typeof value === "string" ? value.split(/\s+/).filter(Boolean) : [];
}

function hasClass(node: Element, name: string) {
  return classes(node).includes(name);
}

/**
 * Twoslash popups sit inside the code line. Their `<pre>`, `<code>` and
 * `<div>`s would otherwise go through the page's MDX components (a full
 * code block inside a tooltip) and break the line's HTML, so they become
 * `<span>`s; block ones keep `display: block` from CSS.
 */
export function rehypeTwoslashPopups() {
  return (tree: Root) => {
    visit(tree, "element", (node: Element) => {
      if (!hasClass(node, "twoslash-popup-container")) return;
      visit(node, "element", (child: Element) => {
        if (child === node) return;
        const tag = child.tagName;
        if (tag !== "code" && !BLOCK.has(tag)) return;
        const names = classes(child);
        child.tagName = "span";
        delete child.properties.class;
        delete child.properties.tabIndex;
        delete child.properties.tabindex;
        child.properties.className = [...names, `twoslash-${BLOCK.has(tag) ? "block" : "code"}`];
      });
    });
  };
}
