import path from "node:path";
import type { Root } from "mdast";
import type { MdxJsxFlowElement } from "mdast-util-mdx-jsx";
import { visit } from "unist-util-visit";
import type { VFile } from "vfile";
import { attribute, jsxElement } from "./jsx";
import { readTypeTable } from "./type-table";

/**
 * `<AutoTypeTable path="./props.ts" name="ButtonProps" />` becomes a
 * `<TypeTable>` of that type's properties at build time. Relative paths
 * start at the page; others at the project root. The files read are added
 * to `file.data.includes`.
 */
export function remarkAutoTypeTable() {
  return (tree: Root, file: VFile) => {
    visit(tree, "mdxJsxFlowElement", (node: MdxJsxFlowElement, index, parent) => {
      if (node.name !== "AutoTypeTable" || index === undefined || !parent) return;
      const spec = attribute(node, "path");
      const name = attribute(node, "name");
      if (!spec || !name) {
        throw new Error(`${file.path ?? "page"}: <AutoTypeTable> needs path and name`);
      }
      const base = spec.startsWith(".") && file.path ? path.dirname(file.path) : process.cwd();
      const target = path.resolve(base, spec);
      (file.data.includes ??= []).push(target);
      const table = jsxElement("TypeTable", { type: JSON.stringify(readTypeTable(target, name)) });
      parent.children.splice(index, 1, table);
    });
  };
}
