import { VFile } from "vfile";
import { findDependencies } from "./dependencies";
import { mdxCacheEnabled, mdxCacheKey, readMdxCache, writeMdxCache } from "./mdx-cache";
import { rehypePlugins, renderRemarkPlugins } from "./pipeline";
import { rehypeSourceLines } from "./rehype-source-lines";
import type { StructuredData } from "./remark-structure";

/** A page compiled to JavaScript, with what the plugins collected. */
export type CompiledMdx = {
  code: string;
  structure: StructuredData;
  math: boolean;
};

/** `sourceLines`: mark blocks with their source line, for the editor's preview (never cached). */
export type CompileOptions = { sourceLines?: boolean };

/**
 * Compiles a page's MDX with the shared pipeline to the code of an MDX
 * component (next-mdx-remote's function body), from .folio-cache/mdx
 * when the page, its includes and the pipeline have not changed.
 */
export async function compileMdx(source: string, path: string | undefined, options: CompileOptions = {}): Promise<CompiledMdx> {
  const cache = mdxCacheEnabled() && !options.sourceLines;
  const key = cache ? mdxCacheKey(source, path, path ? findDependencies(source, path) : []) : "";
  if (cache) {
    const hit = readMdxCache<CompiledMdx>(key);
    if (hit && typeof hit.code === "string") return hit;
  }

  let structure: StructuredData = { headings: [], sections: [] };
  let math = false;
  const collect = () => (_tree: unknown, file: VFile) => {
    if (file.data.structure) structure = file.data.structure;
    math = file.data.math === true;
  };
  // Imported when needed: MDX's compiler is ESM-only, which scripts run by tsx can only import().
  const { serialize } = await import("next-mdx-remote/serialize");
  const { compiledSource } = await serialize(
    new VFile({ value: source, path }),
    { mdxOptions: { remarkPlugins: [...renderRemarkPlugins, collect], rehypePlugins: options.sourceLines ? [...rehypePlugins, rehypeSourceLines] : rehypePlugins } },
    // React Server Components: no MDX provider.
    true
  );
  const result: CompiledMdx = { code: compiledSource, structure, math };
  if (cache) writeMdxCache(key, result);
  return result;
}
