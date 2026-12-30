import rehypeShiki from "@shikijs/rehype";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypeKatex from "rehype-katex";
import remarkDirective from "remark-directive";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import { unified, type PluggableList } from "unified";
import { VFile } from "vfile";
import { shikiOptions } from "./rehype-code";
import { rehypeTwoslashPopups } from "./rehype-twoslash-popups";
import { remarkAccordionLevel } from "./remark-accordion-level";
import { remarkAdmonition } from "./remark-admonition";
import { remarkApi } from "./remark-api";
import { remarkAutoTypeTable } from "./remark-auto-type-table";
import { remarkDiagrams } from "./remark-diagrams";
import { remarkFiles } from "./remark-files";
import { remarkHeadings } from "./remark-headings";
import { remarkImage } from "./remark-image";
import { remarkInclude } from "./remark-include";
import { remarkInlineToc } from "./remark-inline-toc";
import { remarkLiteralProps } from "./remark-literal-props";
import { remarkNpm } from "./remark-npm";
import { remarkSteps } from "./remark-steps";
import { remarkStructure, type StructuredData } from "./remark-structure";
import { remarkTsToJs } from "./remark-ts-to-js";

/**
 * The one list of MDX plugins. Everything that renders or indexes a page
 * (the docs route, search, llms.txt) goes through these, so a plugin added
 * here applies everywhere.
 */
export const remarkPlugins: PluggableList = [
  // First, so included files go through everything below.
  remarkInclude,
  remarkGfm,
  remarkDirective,
  remarkAdmonition,
  remarkMath,
  remarkLiteralProps,
  remarkNpm,
  remarkTsToJs,
  remarkFiles,
  remarkSteps,
  remarkDiagrams,
  // API reference pages: before the headings, so their sections join the table of contents and search.
  remarkApi,
  remarkAccordionLevel,
  remarkHeadings,
  remarkInlineToc,
  remarkStructure,
];

/**
 * Plugins only the rendered page needs: they read other files (or the
 * network) and add nothing to search.
 */
export const renderRemarkPlugins: PluggableList = [
  ...remarkPlugins,
  remarkAutoTypeTable,
  remarkImage,
];

export const rehypePlugins: PluggableList = [
  // Before shiki, which would otherwise color math as code.
  rehypeKatex,
  [rehypeShiki, shikiOptions],
  rehypeTwoslashPopups,
  [rehypeAutolinkHeadings, { behavior: "wrap" }],
];

/**
 * Headings and section text of a page without rendering it, for search
 * indexes and other build-time tooling.
 */
export function extractStructure(source: string, path?: string): StructuredData {
  const processor = unified().use(remarkParse).use(remarkMdx).use(remarkPlugins);
  const file = new VFile({ value: source, path });
  processor.runSync(processor.parse(file), file);
  return file.data.structure ?? { headings: [], sections: [] };
}
