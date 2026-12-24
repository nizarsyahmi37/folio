import { compileMDX } from "next-mdx-remote/rsc";
import type { VFile } from "vfile";
import { mdxComponents } from "@/components/docs/mdx-components";
import { rehypePlugins, remarkPlugins } from "./pipeline";
import type { StructuredData } from "./remark-structure";

/**
 * Renders a page's MDX with the shared pipeline and returns the React
 * content plus the headings and section text the plugins collected.
 */
export async function compileDoc(source: string) {
  let structure: StructuredData = { headings: [], sections: [] };
  const collect = () => (_tree: unknown, file: VFile) => {
    if (file.data.structure) structure = file.data.structure;
  };

  const { content } = await compileMDX({
    source,
    components: mdxComponents,
    options: {
      mdxOptions: {
        remarkPlugins: [...remarkPlugins, collect],
        rehypePlugins,
      },
    },
  });

  return { content, headings: structure.headings, structure };
}
