import { cacheLife } from "next/cache";
import { findDependencies, fingerprint } from "./dependencies";
import { renderDoc } from "./render";

// `deps` is only part of the cache key.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function compileCached(source: string, path: string | undefined, deps: string) {
  // Cached for good: the output only depends on the source text, the page's
  // path and the files it includes (`deps` changes when they do). This
  // also lets shiki's tokenizer read the clock, which a prerender may not do.
  "use cache";
  cacheLife("max");
  return renderDoc(source, path);
}

/**
 * Renders a page's MDX with the shared pipeline and returns the React
 * content, the headings and section text the plugins collected, and
 * whether the page has math. `path` is the MDX file, for relative images
 * and includes.
 *
 * `npm run build:static` uses `./compile.static.ts` instead (see
 * next.config.ts): a static export cannot use Cache Components.
 */
export async function compileDoc(source: string, path?: string) {
  const deps = path ? fingerprint(findDependencies(source, path)) : "";
  return compileCached(source, path, deps);
}
