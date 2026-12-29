// Fills in a new site's name, URL, theme, languages, search and ads after
// the template is copied. Each change is a small text edit to a file the
// site owns anyway (lib/site-config.ts, lib/i18n.ts, .env.local), so
// `create-folio upgrade` merges later template changes around it.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const THEMES = ["paper", "ink", "slate"];
export const SEARCH = ["builtin", "algolia"];

const LANGUAGE_TAG = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
const ADSENSE_CLIENT = /^ca-pub-\d{10,20}$/;
const ALGOLIA_APP_ID = /^[A-Z0-9]{6,20}$/i;
const ALGOLIA_INDEX = /^[\w.-]{1,200}$/;

/** "my-docs" → "My docs". */
export function titleFromDir(dir) {
  const words = dir.replace(/[-_.]+/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : "My docs";
}

/** `"fr, de"` → `["fr", "de"]`; throws on anything that is not a language tag. */
export function parseLanguages(value) {
  const list = [...new Set(String(value).split(/[\s,]+/).filter(Boolean))];
  for (const lang of list) {
    if (!LANGUAGE_TAG.test(lang)) throw new Error(`"${lang}" is not a language tag like "en", "fr" or "pt-BR"`);
  }
  if (list.length === 0) throw new Error("give at least one language, such as en");
  return list;
}

/** Throws with a readable message when an answer can't be used. */
export function validateOptions(options) {
  if (options.url !== undefined) {
    let url;
    try {
      url = new URL(options.url);
    } catch {
      throw new Error(`"${options.url}" is not a URL like https://docs.example.com`);
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("the site URL must start with https:// or http://");
  }
  if (options.theme !== undefined && !THEMES.includes(options.theme)) {
    throw new Error(`theme must be one of ${THEMES.join(", ")}`);
  }
  if (options.search !== undefined && !SEARCH.includes(options.search)) {
    throw new Error(`search must be one of ${SEARCH.join(", ")}`);
  }
  if (options.adsense && !ADSENSE_CLIENT.test(options.adsense)) {
    throw new Error(`"${options.adsense}" is not an AdSense publisher id like ca-pub-1234567890123456`);
  }
  const algolia = options.algolia ?? {};
  if (algolia.appId && !ALGOLIA_APP_ID.test(algolia.appId)) throw new Error(`"${algolia.appId}" is not an Algolia application id`);
  if (algolia.indexName && !ALGOLIA_INDEX.test(algolia.indexName)) throw new Error(`"${algolia.indexName}" is not an Algolia index name`);
}

function replaceOnce(source, pattern, replacement, what, warnings) {
  if (!pattern.test(source)) {
    warnings.push(`could not set ${what}; edit it by hand`);
    return source;
  }
  return source.replace(pattern, replacement);
}

/**
 * Applies the answers to the site in `dir`. Returns warnings for anything
 * it could not set (a template that has moved on), without failing.
 */
export function personalize(dir, options) {
  validateOptions(options);
  const warnings = [];

  const configPath = join(dir, "lib/site-config.ts");
  if (existsSync(configPath)) {
    let config = readFileSync(configPath, "utf8");
    if (options.name !== undefined) {
      config = replaceOnce(config, /^(\s*name:\s*)"[^"\n]*",/m, (_, lead) => `${lead}${JSON.stringify(options.name)},`, "the site name", warnings);
    }
    if (options.url !== undefined) {
      config = replaceOnce(
        config,
        /^(\s*url:\s*process\.env\.NEXT_PUBLIC_SITE_URL\s*\?\?\s*)"[^"\n]*",/m,
        (_, lead) => `${lead}${JSON.stringify(options.url.replace(/\/+$/, ""))},`,
        "the site URL",
        warnings
      );
    }
    if (options.theme !== undefined) {
      config = replaceOnce(config, /^(\s*theme:\s*)"[a-z]+",/m, (_, lead) => `${lead}"${options.theme}",`, "the theme", warnings);
    }
    writeFileSync(configPath, config);
  } else if (options.name !== undefined || options.url !== undefined || options.theme !== undefined) {
    warnings.push("lib/site-config.ts is missing; name, URL and theme were not set");
  }

  if (options.languages && options.languages.length > 0) {
    const i18nPath = join(dir, "lib/i18n.ts");
    if (existsSync(i18nPath)) {
      let i18n = readFileSync(i18nPath, "utf8");
      const block = /(export const i18n: I18nConfig = \{[\s\S]*?\n\};)/.exec(i18n)?.[1];
      if (!block) warnings.push("could not set the languages in lib/i18n.ts; edit it by hand");
      else {
        let next = replaceOnce(block, /defaultLanguage:\s*"[^"]*"/, `defaultLanguage: ${JSON.stringify(options.languages[0])}`, "the default language", warnings);
        next = replaceOnce(next, /languages:\s*\[[^\]]*\]/, `languages: ${JSON.stringify(options.languages).replace(/","/g, '", "')}`, "the languages", warnings);
        i18n = i18n.replace(block, next);
        writeFileSync(i18nPath, i18n);
      }
    }
  }

  const env = [];
  if (options.search === "algolia") {
    const { appId = "", searchKey = "", indexName = "" } = options.algolia ?? {};
    env.push(
      "# Algolia search (lib/search/algolia.ts). The search-only key is public;",
      "# ALGOLIA_ADMIN_KEY uploads the pages after each build. Keep it secret.",
      `${appId ? "" : "# "}NEXT_PUBLIC_ALGOLIA_APP_ID=${appId}`,
      `${searchKey ? "" : "# "}NEXT_PUBLIC_ALGOLIA_SEARCH_KEY=${searchKey}`,
      `${indexName ? "" : "# "}NEXT_PUBLIC_ALGOLIA_INDEX=${indexName}`,
      "# ALGOLIA_ADMIN_KEY=",
      ""
    );
  }
  if (options.adsense) {
    env.push(
      "# Google AdSense: create display ad units, then paste their slot ids.",
      `NEXT_PUBLIC_ADSENSE_CLIENT_ID=${options.adsense}`,
      "# NEXT_PUBLIC_ADSENSE_SLOT_DOCS_SIDEBAR=",
      "# NEXT_PUBLIC_ADSENSE_SLOT_DOCS_ARTICLE=",
      "# NEXT_PUBLIC_ADSENSE_SLOT_HOME=",
      ""
    );
  }
  if (env.length) {
    const envPath = join(dir, ".env.local");
    const before = existsSync(envPath) ? readFileSync(envPath, "utf8").replace(/\n*$/, "\n\n") : "";
    writeFileSync(envPath, before + env.join("\n"));
  }
  return warnings;
}
