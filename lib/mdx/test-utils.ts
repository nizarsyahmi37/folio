import path from "node:path";
import type { Root } from "mdast";
import type { MdxJsxFlowElement } from "mdast-util-mdx-jsx";
import remarkGfm from "remark-gfm";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import { unified, type PluggableList } from "unified";
import { visit } from "unist-util-visit";
import { VFile } from "vfile";

/** Test helpers for remark plugins. */
export const FIXTURES = path.join(__dirname, "__fixtures__");
export const PAGE = path.join(FIXTURES, "page.mdx");

/** Parses MDX and runs `plugins` on it, as a page at `filePath`. */
export function run(source: string, plugins: PluggableList, filePath = PAGE) {
  const processor = unified().use(remarkParse).use(remarkMdx).use(remarkGfm).use(plugins);
  const file = new VFile({ value: source, path: filePath });
  const tree = processor.runSync(processor.parse(file), file) as Root;
  return { tree, file };
}

/** JSX elements in the tree, optionally only those named `name`. */
export function elements(tree: Root, name?: string) {
  const found: MdxJsxFlowElement[] = [];
  visit(tree, "mdxJsxFlowElement", (node: MdxJsxFlowElement) => {
    if (!name || node.name === name) found.push(node);
  });
  return found;
}

/** A JSX element's attributes as an object. */
export function attrs(node: MdxJsxFlowElement) {
  return Object.fromEntries(
    node.attributes.map((a) => (a.type === "mdxJsxAttribute" ? [a.name, a.value] : ["...", null]))
  );
}
