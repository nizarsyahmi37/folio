import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import type { PluggableList } from "unified";

/**
 * The one list of MDX plugins. Everything that renders or indexes a page
 * (the docs route, search, llms.txt) goes through these, so a plugin added
 * here applies everywhere.
 */
export const remarkPlugins: PluggableList = [remarkGfm];

export const rehypePlugins: PluggableList = [
  rehypeSlug,
  [rehypeAutolinkHeadings, { behavior: "wrap" }],
];
