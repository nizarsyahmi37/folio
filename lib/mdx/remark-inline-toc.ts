import type { Root } from "mdast";
import type { MdxJsxFlowElement } from "mdast-util-mdx-jsx";
import { visit } from "unist-util-visit";
import type { VFile } from "vfile";

/**
 * Passes the page's headings to every `<InlineTOC />` as a JSON `items`
 * attribute, so the component can render without reading the page. Run
 * after `remarkHeadings`.
 */
export function remarkInlineToc() {
  return (tree: Root, file: VFile) => {
    const items = JSON.stringify(file.data.headings ?? []);
    visit(tree, "mdxJsxFlowElement", (node: MdxJsxFlowElement) => {
      if (node.name !== "InlineTOC") return;
      node.attributes = node.attributes.filter(
        (attr) => !(attr.type === "mdxJsxAttribute" && attr.name === "items")
      );
      node.attributes.push({ type: "mdxJsxAttribute", name: "items", value: items });
    });
  };
}
