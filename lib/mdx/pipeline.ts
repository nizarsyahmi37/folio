import rehypeAutolinkHeadings from "rehype-autolink-headings";
import remarkGfm from "remark-gfm";
import type { PluggableList } from "unified";
import { remarkHeadings } from "./remark-headings";

/**
 * The one list of MDX plugins. Everything that renders or indexes a page
 * (the docs route, search, llms.txt) goes through these, so a plugin added
 * here applies everywhere.
 */
export const remarkPlugins: PluggableList = [remarkGfm, remarkHeadings];

export const rehypePlugins: PluggableList = [
  [rehypeAutolinkHeadings, { behavior: "wrap" }],
];
