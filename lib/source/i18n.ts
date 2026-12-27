import { isMetaPath, type ContentSource, type SourceFile } from "./types";

export type LanguageOptions = {
  /** The language to show. */
  language: string;
  defaultLanguage: string;
  languages: string[];
  /** `dot`: `setup.fr.mdx` next to `setup.mdx`. `dir`: `fr/setup.mdx` next to `en/setup.mdx`. */
  parser: "dot" | "dir";
};

/** A source for one language: its own files, plus the default language's for anything not translated. */
export type LocalizedSource = ContentSource & {
  /** The language a file's content is in: the requested one, or the default when it is not translated. */
  languageOf(path: string): string;
};

type Entry = { real: string; lang: string; type: SourceFile["type"] };

/** `setup.fr.mdx` → `["setup.mdx", "fr"]`; `meta.fr.json` → `["meta.json", "fr"]`. */
function splitDot(path: string, languages: string[]): [string, string | undefined] {
  const match = /^(.*?)\.([^./]+)\.(mdx|md|json)$/.exec(path);
  if (!match || !languages.includes(match[2])) return [path, undefined];
  if (match[3] === "json" && !/(^|\/)meta$/.test(match[1])) return [path, undefined];
  return [`${match[1]}.${match[3]}`, match[2]];
}

/** `fr/setup.mdx` → `["setup.mdx", "fr"]`. Files outside a language folder belong to none. */
function splitDir(path: string, languages: string[]): [string, string | undefined] {
  const slash = path.indexOf("/");
  const first = slash === -1 ? "" : path.slice(0, slash);
  return languages.includes(first) ? [path.slice(slash + 1), first] : [path, undefined];
}

/**
 * Shows `source` in one language. Paths are the same in every language
 * (`setup.mdx`), so pages keep their URL across languages; reads go to the
 * translated file when there is one, and to the default language's
 * otherwise. Folders take the translated `meta.json` when there is one.
 */
export function localizedSource(source: ContentSource, options: LanguageOptions): LocalizedSource {
  const { language, defaultLanguage, languages, parser } = options;
  let files: Map<string, Entry> | undefined;

  const map = () => {
    if (files) return files;
    const own = new Map<string, Entry>();
    const fallback = new Map<string, Entry>();
    for (const file of source.list()) {
      const [path, tagged] =
        parser === "dir" ? splitDir(file.path, languages) : splitDot(file.path, languages);
      const lang = tagged ?? (parser === "dot" ? defaultLanguage : undefined);
      if (!lang) continue;
      const entry = { real: file.path, lang, type: isMetaPath(path) ? ("meta" as const) : file.type };
      // An explicit `setup.en.mdx` beats `setup.mdx` for the default language.
      if (lang === language) {
        if (!own.has(path) || tagged) own.set(path, entry);
      } else if (lang === defaultLanguage) {
        if (!fallback.has(path) || tagged) fallback.set(path, entry);
      }
    }
    files = new Map([...fallback, ...own]);
    return files;
  };

  const real = (path: string) => map().get(path)?.real ?? path;

  return {
    list: () => [...map()].map(([path, entry]) => ({ path, type: entry.type })),
    read: (path) => (map().has(path) ? source.read(real(path)) : null),
    locate: (path) => source.locate(real(path)),
    lastModified: source.lastModified ? (path) => source.lastModified!(real(path)) : undefined,
    resolve: (path) => source.resolve?.(real(path)) ?? real(path),
    languageOf: (path) => map().get(path)?.lang ?? defaultLanguage,
  };
}
