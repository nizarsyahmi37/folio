import GithubSlugger from "github-slugger";
import type { Heading, Root } from "mdast";
import { toString } from "mdast-util-to-string";
import { visit } from "unist-util-visit";
import type { VFile } from "vfile";

export type DocHeading = {
  id: string;
  text: string;
  depth: 2 | 3;
};

declare module "vfile" {
  interface DataMap {
    /** `##` and `###` headings, for the table of contents. */
    headings: DocHeading[];
  }
}

/**
 * Gives every heading an `id` with github-slugger (the same rules as
 * rehype-slug, including `-1`, `-2` for repeats) and collects `##` / `###`
 * headings into `file.data.headings`. The id is set on the node itself, so
 * the rendered HTML and the table of contents always agree.
 */
export function remarkHeadings() {
  return (tree: Root, file: VFile) => {
    const slugger = new GithubSlugger();
    const headings: DocHeading[] = [];

    visit(tree, "heading", (node: Heading) => {
      const text = toString(node).trim();
      const data = (node.data ??= {});
      const props = (data.hProperties ??= {}) as Record<string, unknown>;
      const id =
        typeof props.id === "string" && props.id ? props.id : slugger.slug(text);
      props.id = id;

      if (node.depth === 2 || node.depth === 3) {
        headings.push({ id, text, depth: node.depth });
      }
    });

    file.data.headings = headings;
  };
}
