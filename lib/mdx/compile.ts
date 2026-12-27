import { cacheLife } from "next/cache";
import { findDependencies, fingerprint } from "./dependencies";
import { renderDoc } from "./render";

async function compileCached(
  source: string,
  path: string | undefined,
  lang: string | undefined,
  base: string | undefined,
  // Only part of the cache key.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  deps: string
) {
  // Cached for good: the output only depends on the source text, the page's
  // path and the files it includes (`deps` changes when they do). This
  // also lets shiki's tokenizer read the clock, which a prerender may not do.
  "use cache";
  cacheLife("max");
  return renderDoc(source, path, lang, base);
}

/**
 * Renders a page's MDX with the shared pipeline and returns the React
 * content, the headings and section text the plugins collected, and
 * whether the page has math. `path` is the MDX file, for relative images
 * and includes; `lang` the language it is written in, for the labels
 * components add (callouts, tables); `base` the docs URL the page is shown
 * under (`/fr/docs`), where its `/docs/…` links point.
 *
 * `npm run build:static` uses `./compile.static.ts` instead (see
 * next.config.ts): a static export cannot use Cache Components.
 */
export async function compileDoc(source: string, path?: string, lang?: string, base?: string) {
  const deps = path ? fingerprint(findDependencies(source, path)) : "";
  return compileCached(source, path, lang, base, deps);
}
