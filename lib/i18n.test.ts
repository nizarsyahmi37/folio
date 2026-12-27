import { describe, expect, it } from "vitest";
import {
  docsBase,
  localizeHref,
  hasLanguageRoutes,
  languageName,
  preferredLanguage,
  prefixedLanguages,
  splitLanguage,
  switchLanguage,
  textDirection,
  usesLatinScript,
  validateI18n,
  type I18nConfig,
} from "./i18n";

const multi: I18nConfig = {
  defaultLanguage: "en",
  languages: ["en", "fr", "pt-BR", "ar"],
  parser: "dot",
  hideLocale: "default-locale",
};
const never: I18nConfig = { ...multi, hideLocale: "never" };
const single: I18nConfig = { ...multi, languages: ["en"] };

describe("validateI18n", () => {
  it("accepts a valid config", () => {
    expect(() => validateI18n(multi)).not.toThrow();
  });

  it("names every problem", () => {
    expect(() => validateI18n({ ...multi, defaultLanguage: "de", languages: ["en", "en", "French"] })).toThrow(
      /"French" is not a language tag[\s\S]*defaultLanguage "de"[\s\S]*duplicates/
    );
  });
});

describe("prefixes", () => {
  it("leaves the default language unprefixed unless hideLocale is never", () => {
    expect(prefixedLanguages(multi)).toEqual(["fr", "pt-BR", "ar"]);
    expect(prefixedLanguages(never)).toEqual(multi.languages);
    expect(hasLanguageRoutes(single)).toBe(false);
    expect(hasLanguageRoutes({ ...single, hideLocale: "never" })).toBe(true);
  });

  it("puts each language's docs under its prefix", () => {
    expect(docsBase("en", multi)).toBe("/docs");
    expect(docsBase("fr", multi)).toBe("/fr/docs");
    expect(docsBase("en", never)).toBe("/en/docs");
  });

  it("splits a path into its language and the rest", () => {
    expect(splitLanguage("/fr/docs/a", multi)).toEqual({ lang: "fr", path: "/docs/a" });
    expect(splitLanguage("/pt-BR/docs", multi)).toEqual({ lang: "pt-BR", path: "/docs" });
    expect(splitLanguage("/docs/a", multi)).toEqual({ lang: "en", path: "/docs/a" });
    // A folder named like a language that isn't configured is just a path.
    expect(splitLanguage("/de/docs", multi)).toEqual({ lang: "en", path: "/de/docs" });
    expect(splitLanguage("/fr", multi)).toEqual({ lang: "fr", path: "/" });
  });

  it("keeps docs links in the page's language", () => {
    expect(localizeHref("/docs/a#b", "/fr/docs")).toBe("/fr/docs/a#b");
    expect(localizeHref("/docs", "/fr/docs")).toBe("/fr/docs");
    expect(localizeHref("/docs-assets/x.png", "/fr/docs")).toBe("/docs-assets/x.png");
    expect(localizeHref("/blog", "/fr/docs")).toBe("/blog");
    expect(localizeHref("/docs/a", "/docs")).toBe("/docs/a");
  });

  it("moves a docs path to another language", () => {
    expect(switchLanguage("/docs/a/b", "fr", multi)).toBe("/fr/docs/a/b");
    expect(switchLanguage("/fr/docs/a", "en", multi)).toBe("/docs/a");
    expect(switchLanguage("/fr/docs", "ar", multi)).toBe("/ar/docs");
    expect(switchLanguage("/blog", "fr", multi)).toBe("/fr/docs");
  });
});

describe("preferredLanguage", () => {
  it("prefers the cookie", () => {
    expect(preferredLanguage("ar", "fr", multi)).toBe("ar");
    expect(preferredLanguage("xx", "fr", multi)).toBe("fr");
  });

  it("follows Accept-Language by quality, then order", () => {
    expect(preferredLanguage(undefined, "de, fr;q=0.8, ar;q=0.9", multi)).toBe("ar");
    expect(preferredLanguage(undefined, "fr-CA", multi)).toBe("fr");
    expect(preferredLanguage(undefined, "pt-br", multi)).toBe("pt-BR");
    expect(preferredLanguage(undefined, "pt-PT", multi)).toBe("pt-BR");
    expect(preferredLanguage(undefined, "fr;q=0, *", multi)).toBe("en");
    expect(preferredLanguage(undefined, null, multi)).toBe("en");
  });
});

describe("language info", () => {
  it("knows which languages are right to left", () => {
    expect(textDirection("ar")).toBe("rtl");
    expect(textDirection("he")).toBe("rtl");
    expect(textDirection("fa-IR")).toBe("rtl");
    expect(textDirection("en")).toBe("ltr");
    expect(textDirection("ja")).toBe("ltr");
  });

  it("names languages in their own language, unless configured", () => {
    expect(languageName("fr", multi)).toBe("Français");
    expect(languageName("de", multi)).toBe("Deutsch");
    expect(languageName("fr", { ...multi, names: { fr: "French" } })).toBe("French");
  });

  it("knows which languages use Latin script", () => {
    expect(usesLatinScript("fr")).toBe(true);
    expect(usesLatinScript("pt-BR")).toBe(true);
    expect(usesLatinScript("ar")).toBe(false);
    expect(usesLatinScript("ja")).toBe(false);
  });
});
