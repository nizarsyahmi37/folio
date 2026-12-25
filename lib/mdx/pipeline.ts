import rehypeShiki from "@shikijs/rehype";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import remarkDirective from "remark-directive";
import remarkGfm from "remark-gfm";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import { unified, type PluggableList } from "unified";
import { VFile } from "vfile";
import { shikiOptions } from "./rehype-code";
import { remarkAdmonition } from "./remark-admonition";
import { remarkHeadings } from "./remark-headings";
import { remarkInlineToc } from "./remark-inline-toc";
import { remarkLiteralProps } from "./remark-literal-props";
import { remarkNpm } from "./remark-npm";
import { remarkStructure, type StructuredData } from "./remark-structure";

/**
 * The one list of MDX plugins. Everything that renders or indexes a page
 * (the docs route, search, llms.txt) goes through these, so a plugin added
 * here applies everywhere.
 */
export const remarkPlugins: PluggableList = [
  remarkGfm,
  remarkDirective,
  remarkAdmonition,
  remarkLiteralProps,
  remarkNpm,
  remarkHeadings,
  remarkInlineToc,
  remarkStructure,
];

export const rehypePlugins: PluggableList = [
  [rehypeShiki, shikiOptions],
  [rehypeAutolinkHeadings, { behavior: "wrap" }],
];

/**
 * Headings and section text of a page without rendering it, for search
 * indexes and other build-time tooling.
 */
export function extractStructure(source: string): StructuredData {
  const processor = unified().use(remarkParse).use(remarkMdx).use(remarkPlugins);
  const file = new VFile(source);
  processor.runSync(processor.parse(file), file);
  return file.data.structure ?? { headings: [], sections: [] };
}
