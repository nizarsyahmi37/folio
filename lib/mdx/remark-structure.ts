import type { Nodes, Root } from "mdast";
import { toString } from "mdast-util-to-string";
import type { VFile } from "vfile";
import type { DocHeading } from "./remark-headings";

export type DocSection = {
  /** Id of the heading the text sits under; `null` before the first heading. */
  heading: string | null;
  text: string;
};

export type StructuredData = {
  headings: DocHeading[];
  sections: DocSection[];
};

declare module "vfile" {
  interface DataMap {
    /** Headings and plain text per section, for search and AI features. */
    structure: StructuredData;
  }
}

/** Blocks whose text is collected; their children are not visited again. */
const TEXT_BLOCKS = new Set(["paragraph", "tableCell"]);
/** Blocks that are skipped entirely. */
const SKIP = new Set(["code", "html", "yaml", "mdxjsEsm", "mdxFlowExpression"]);

/**
 * Splits the page into sections by heading and collects their plain text
 * into `file.data.structure`. Run after `remarkHeadings`, which assigns the
 * heading ids.
 */
export function remarkStructure() {
  return (tree: Root, file: VFile) => {
    const sections: DocSection[] = [];
    let current: string | null = null;

    const push = (text: string) => {
      const clean = text.replace(/\s+/g, " ").trim();
      if (clean) sections.push({ heading: current, text: clean });
    };

    const walk = (node: Nodes) => {
      if (SKIP.has(node.type)) return;
      if (node.type === "heading") {
        const id = (node.data?.hProperties as { id?: unknown } | undefined)?.id;
        current = typeof id === "string" ? id : null;
        return;
      }
      if (TEXT_BLOCKS.has(node.type)) {
        push(toString(node));
        return;
      }
      if ("children" in node) {
        for (const child of node.children) walk(child as Nodes);
      }
    };

    walk(tree);
    file.data.structure = { headings: file.data.headings ?? [], sections };
  };
}
