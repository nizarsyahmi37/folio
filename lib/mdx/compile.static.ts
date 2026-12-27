import { renderDoc } from "./render";

/**
 * `compileDoc` for `npm run build:static`, which turns off Cache Components
 * (a static export does not support them). Each page renders once at build
 * time, so there is nothing to cache.
 */
export async function compileDoc(source: string, path?: string, lang?: string, base?: string) {
  return renderDoc(source, path, lang, base);
}
