import { compileMDX } from "next-mdx-remote/rsc";
import { VFile } from "vfile";
import { getMdxComponents } from "@/components/docs/mdx";
import { rehypePlugins, renderRemarkPlugins } from "./pipeline";
import type { StructuredData } from "./remark-structure";

/**
 * Renders a page's MDX with the shared pipeline (`lang`: the language it is
 * written in; `base`: the docs URL it is shown under): the React content, the
 * headings and section text the plugins collected, and whether the page
 * has math. Uncached; use `compileDoc` from `./compile`.
 */
export async function renderDoc(source: string, path: string | undefined, lang?: string, base?: string) {
  let structure: StructuredData = { headings: [], sections: [] };
  let math = false;
  const collect = () => (_tree: unknown, file: VFile) => {
    if (file.data.structure) structure = file.data.structure;
    math = file.data.math === true;
  };

  const { content } = await compileMDX({
    source: new VFile({ value: source, path }),
    components: getMdxComponents(lang, base),
    options: {
      mdxOptions: {
        remarkPlugins: [...renderRemarkPlugins, collect],
        rehypePlugins,
      },
    },
  });

  return { content, headings: structure.headings, structure, math };
}
