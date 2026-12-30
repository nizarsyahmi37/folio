import type { Code, Root, RootContent } from "mdast";
import { visit } from "unist-util-visit";
import type { VFile } from "vfile";
import { jsxElement } from "./jsx";

declare module "vfile" {
  interface DataMap {
    /** The page has `$…$` or `$$…$$` math, so it needs the KaTeX styles. */
    math: boolean;
  }
}

/**
 * ```` ```mermaid ```` code blocks become `<Mermaid chart="…" />`, drawn in
 * the browser. Also notes in `file.data.math` whether the page has math.
 * Runs after `remark-math`.
 */
export function remarkDiagrams() {
  return (tree: Root, file: VFile) => {
    file.data.math = false;
    visit(tree, (node, index, parent) => {
      if (node.type === "math" || node.type === "inlineMath") file.data.math = true;
      if (node.type !== "code" || index === undefined || !parent) return;
      const code = node as Code;
      if (code.lang !== "mermaid") return;
      const chart = jsxElement("Mermaid", { chart: code.value });
      // Where it came from, for the editor's preview.
      chart.position = code.position;
      parent.children.splice(index, 1, chart as RootContent);
    });
  };
}
