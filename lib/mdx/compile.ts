import { cacheLife } from "next/cache";
import { compileMDX } from "next-mdx-remote/rsc";
import { VFile } from "vfile";
import { mdxComponents } from "@/components/docs/mdx";
import { findDependencies, fingerprint } from "./dependencies";
import { rehypePlugins, renderRemarkPlugins } from "./pipeline";
import type { StructuredData } from "./remark-structure";

// `deps` is only part of the cache key.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function compileCached(source: string, path: string | undefined, deps: string) {
  // Cached for good: the output only depends on the source text, the page's
  // path and the files it includes (`deps` changes when they do). This
  // also lets shiki's tokenizer read the clock, which a prerender may not do.
  "use cache";
  cacheLife("max");

  let structure: StructuredData = { headings: [], sections: [] };
  let math = false;
  const collect = () => (_tree: unknown, file: VFile) => {
    if (file.data.structure) structure = file.data.structure;
    math = file.data.math === true;
  };

  const { content } = await compileMDX({
    source: new VFile({ value: source, path }),
    components: mdxComponents,
    options: {
      mdxOptions: {
        remarkPlugins: [...renderRemarkPlugins, collect],
        rehypePlugins,
      },
    },
  });

  return { content, headings: structure.headings, structure, math };
}

/**
 * Renders a page's MDX with the shared pipeline and returns the React
 * content, the headings and section text the plugins collected, and
 * whether the page has math. `path` is the MDX file, for relative images
 * and includes.
 */
export async function compileDoc(source: string, path?: string) {
  const deps = path ? fingerprint(findDependencies(source, path)) : "";
  return compileCached(source, path, deps);
}
