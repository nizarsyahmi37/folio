/**
 * Languages of the docs. With one language (the default) nothing changes:
 * pages live at `/docs/…`. Add languages to translate the docs:
 *
 *   languages: ["en", "fr"]  →  /docs/… in English, /fr/docs/… in French
 *
 * - `parser` says how translations sit in content/docs:
 *   - `"dot"`: next to the page, `setup.fr.mdx` beside `setup.mdx`, and
 *     `meta.fr.json` beside `meta.json`.
 *   - `"dir"`: one folder per language, `content/docs/en/…` and
 *     `content/docs/fr/…`.
 * - `hideLocale`: `"default-locale"` keeps the default language at `/docs`;
 *   `"never"` puts every language under its prefix (`/en/docs`).
 * - `names`: what the language switcher calls each language. By default,
 *   each language's own name for itself ("Français").
 *
 * A page without a translation shows the default language's page, with a
 * note that it is not translated yet.
 *
 * next.config.ts imports this file, so it only uses relative imports.
 */
export type I18nConfig = {
  defaultLanguage: string;
  languages: string[];
  parser: "dot" | "dir";
  hideLocale: "default-locale" | "never";
  names?: Record<string, string>;
};

export const i18n: I18nConfig = {
  defaultLanguage: "en",
  languages: ["en"],
  parser: "dot",
  hideLocale: "default-locale",
};

/** The cookie the language switcher sets; the proxy prefers it over the browser's languages. */
export const LANGUAGE_COOKIE = "folio-language";

const LANGUAGE_TAG = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;

/** Throws when the config can't work, naming the problem. next.config.ts calls it. */
export function validateI18n(config: I18nConfig = i18n): void {
  const problems: string[] = [];
  for (const lang of config.languages) {
    if (!LANGUAGE_TAG.test(lang)) problems.push(`"${lang}" is not a language tag like "fr" or "pt-BR"`);
  }
  if (!config.languages.includes(config.defaultLanguage)) {
    problems.push(`defaultLanguage "${config.defaultLanguage}" is not in languages`);
  }
  if (new Set(config.languages).size !== config.languages.length) problems.push("languages has duplicates");
  if (problems.length) throw new Error(`Invalid i18n config in lib/i18n.ts:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
}

/** Languages served under a `/<lang>` prefix. */
export function prefixedLanguages(config: I18nConfig = i18n): string[] {
  return config.hideLocale === "never"
    ? config.languages
    : config.languages.filter((lang) => lang !== config.defaultLanguage);
}

/** True when any language lives under a prefix, so the `/[lang]` routes are built. */
export function hasLanguageRoutes(config: I18nConfig = i18n): boolean {
  return prefixedLanguages(config).length > 0;
}

/** True with more than one language. */
export function isMultilingual(config: I18nConfig = i18n): boolean {
  return config.languages.length > 1;
}

export function isLanguage(value: string | undefined, config: I18nConfig = i18n): value is string {
  return value !== undefined && config.languages.includes(value);
}

/** Where a language's docs start: `/docs`, or `/fr/docs`. */
export function docsBase(lang: string = i18n.defaultLanguage, config: I18nConfig = i18n): string {
  return prefixedLanguages(config).includes(lang) ? `/${lang}/docs` : "/docs";
}

/**
 * A link in a page shown under `base` (`/fr/docs`): `/docs/a` becomes
 * `/fr/docs/a`, so readers stay in their language. Other links are kept.
 */
export function localizeHref(href: string, base: string): string {
  if (base === "/docs" || !/^\/docs(?=$|[/#?])/.test(href)) return href;
  return base + href.slice("/docs".length);
}

/**
 * The language a path is in, and the path without its prefix:
 * `/fr/docs/a` → `{ lang: "fr", path: "/docs/a" }`. Unprefixed paths are in
 * the default language.
 */
export function splitLanguage(pathname: string, config: I18nConfig = i18n): { lang: string; path: string } {
  const first = pathname.split("/")[1];
  if (first && prefixedLanguages(config).includes(first)) {
    return { lang: first, path: pathname.slice(first.length + 1) || "/" };
  }
  return { lang: config.defaultLanguage, path: pathname };
}

/** A docs path in another language: `/fr/docs/a` → `/docs/a` for the default language. */
export function switchLanguage(pathname: string, to: string, config: I18nConfig = i18n): string {
  const { path } = splitLanguage(pathname, config);
  if (path !== "/docs" && !path.startsWith("/docs/")) return docsBase(to, config);
  return docsBase(to, config) + path.slice("/docs".length);
}

const RTL = new Set(["ar", "arc", "ckb", "dv", "fa", "he", "ks", "ku-Arab", "ps", "sd", "ug", "ur", "yi"]);

/** `rtl` for right-to-left scripts (Arabic, Hebrew, Persian, …), `ltr` otherwise. */
export function textDirection(lang: string): "ltr" | "rtl" {
  try {
    const locale = new Intl.Locale(lang) as Intl.Locale & {
      getTextInfo?: () => { direction?: string };
      textInfo?: { direction?: string };
    };
    const direction = locale.getTextInfo?.().direction ?? locale.textInfo?.direction;
    if (direction === "rtl" || direction === "ltr") return direction;
  } catch {
    // Not a valid tag; fall through to the list.
  }
  return RTL.has(lang) || RTL.has(lang.split("-")[0]) ? "rtl" : "ltr";
}

/** The language's name for the switcher: `names[lang]`, or its own name ("Français"). */
export function languageName(lang: string, config: I18nConfig = i18n): string {
  const custom = config.names?.[lang];
  if (custom) return custom;
  try {
    const name = new Intl.DisplayNames([lang], { type: "language" }).of(lang);
    if (name) return name.charAt(0).toLocaleUpperCase(lang) + name.slice(1);
  } catch {
    // Unknown to Intl.
  }
  return lang;
}

/** True for languages written in Latin script, which the social-image fonts cover. */
export function usesLatinScript(lang: string): boolean {
  try {
    return new Intl.Locale(lang).maximize().script === "Latn";
  } catch {
    return false;
  }
}

/** A language's name as used in a sentence in `inLang`: "anglais" in French. */
export function languageNameIn(lang: string, inLang: string): string {
  try {
    return new Intl.DisplayNames([inLang], { type: "language" }).of(lang) ?? lang;
  } catch {
    return lang;
  }
}

/**
 * The best language for a request: the cookie when it names a language,
 * else the first `Accept-Language` entry we have (`fr-CA` matches `fr`),
 * else the default.
 */
export function preferredLanguage(
  cookie: string | undefined,
  acceptLanguage: string | null,
  config: I18nConfig = i18n
): string {
  if (isLanguage(cookie, config)) return cookie;
  const wanted = (acceptLanguage ?? "")
    .split(",")
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      return { tag: tag.trim(), q: q ? Number(q.slice(2)) : 1, index };
    })
    .filter((entry) => entry.tag && entry.tag !== "*" && entry.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);
  const lower = config.languages.map((lang) => lang.toLowerCase());
  for (const { tag } of wanted) {
    const t = tag.toLowerCase();
    const exact = lower.indexOf(t);
    if (exact !== -1) return config.languages[exact];
    const primary = t.split("-")[0];
    const sameBase = lower.findIndex((lang) => lang === primary || lang.split("-")[0] === primary);
    if (sameBase !== -1) return config.languages[sameBase];
  }
  return config.defaultLanguage;
}
