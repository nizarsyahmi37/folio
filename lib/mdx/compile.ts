import { compileMDX } from "next-mdx-remote/rsc";
import { mdxComponents } from "@/components/docs/mdx-components";
import { rehypePlugins, remarkPlugins } from "./pipeline";

/** Renders a page's MDX with the shared pipeline. */
export async function compileDoc(source: string) {
  const { content } = await compileMDX({
    source,
    components: mdxComponents,
    options: {
      mdxOptions: { remarkPlugins, rehypePlugins },
    },
  });

  return { content };
}
