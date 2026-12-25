import type { Root } from "mdast";
import { visit } from "unist-util-visit";
import type { VFile } from "vfile";

declare module "vfile" {
  interface DataMap {
    /** The page has `$…$` or `$$…$$` math, so it needs the KaTeX styles. */
    math: boolean;
  }
}

/**
 * Notes in `file.data.math` whether the page has math, so only those pages
 * load the KaTeX styles. Runs after `remark-math`.
 */
export function remarkDiagrams() {
  return (tree: Root, file: VFile) => {
    file.data.math = false;
    visit(tree, (node) => {
      if (node.type === "math" || node.type === "inlineMath") file.data.math = true;
    });
  };
}
