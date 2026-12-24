import { compileMDX } from "next-mdx-remote/rsc";
import type { VFile } from "vfile";
import { mdxComponents } from "@/components/docs/mdx-components";
import { rehypePlugins, remarkPlugins } from "./pipeline";
import type { DocHeading } from "./remark-headings";

/**
 * Renders a page's MDX with the shared pipeline and returns the React
 * content plus the headings the plugins collected.
 */
export async function compileDoc(source: string) {
  let headings: DocHeading[] = [];
  const collect = () => (_tree: unknown, file: VFile) => {
    if (file.data.headings) headings = file.data.headings;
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

  return { content, headings };
}
