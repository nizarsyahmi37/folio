import { describe, expect, it } from "vitest";
import { localizedSource, type LanguageOptions } from "./i18n";
import { createLoader } from "./loader";
import { memorySource } from "./test-utils";

const options = (language: string, parser: LanguageOptions["parser"]): LanguageOptions => ({
  language,
  defaultLanguage: "en",
  languages: ["en", "fr"],
  parser,
});

const paths = (source: { list(): { path: string }[] }) => source.list().map((f) => f.path).sort();

describe("localizedSource with the dot parser", () => {
  const files = memorySource({
    "index.mdx": "home",
    "index.fr.mdx": "accueil",
    "setup.mdx": "setup",
    "guides/meta.json": '{"title":"Guides"}',
    "guides/meta.fr.json": '{"title":"Guides FR"}',
    "guides/deploy.mdx": "deploy",
    "guides/deploy.fr.mdx": "déployer",
  });

  it("shows the default language without the translations", () => {
    const en = localizedSource(files, options("en", "dot"));
    expect(paths(en)).toEqual(["guides/deploy.mdx", "guides/meta.json", "index.mdx", "setup.mdx"]);
    expect(en.read("index.mdx")).toBe("home");
    expect(en.languageOf("setup.mdx")).toBe("en");
  });

  it("reads translations under the default language's paths", () => {
    const fr = localizedSource(files, options("fr", "dot"));
    expect(paths(fr)).toEqual(["guides/deploy.mdx", "guides/meta.json", "index.mdx", "setup.mdx"]);
    expect(fr.read("index.mdx")).toBe("accueil");
    expect(fr.read("guides/meta.json")).toBe('{"title":"Guides FR"}');
    expect(fr.resolve?.("guides/deploy.mdx")).toBe("guides/deploy.fr.mdx");
    expect(fr.languageOf("index.mdx")).toBe("fr");
  });

  it("falls back to the default language for untranslated pages", () => {
    const fr = localizedSource(files, options("fr", "dot"));
    expect(fr.read("setup.mdx")).toBe("setup");
    expect(fr.languageOf("setup.mdx")).toBe("en");
    expect(fr.read("missing.mdx")).toBeNull();
  });

  it("prefers an explicit setup.en.mdx over setup.mdx", () => {
    const en = localizedSource(
      memorySource({ "setup.mdx": "plain", "setup.en.mdx": "tagged" }),
      options("en", "dot")
    );
    expect(paths(en)).toEqual(["setup.mdx"]);
    expect(en.read("setup.mdx")).toBe("tagged");
  });

  it("keeps dots that aren't languages", () => {
    const en = localizedSource(memorySource({ "v1.2.mdx": "old", "config.fr.json": "{}" }), options("en", "dot"));
    expect(paths(en)).toEqual(["v1.2.mdx"]);
  });
});

describe("localizedSource with the dir parser", () => {
  const files = memorySource({
    "en/index.mdx": "home",
    "en/setup.mdx": "setup",
    "en/meta.json": '{"pages":["setup"]}',
    "fr/index.mdx": "accueil",
    "notes.mdx": "outside every language",
  });

  it("maps each language folder onto the same paths", () => {
    const en = localizedSource(files, options("en", "dir"));
    expect(paths(en)).toEqual(["index.mdx", "meta.json", "setup.mdx"]);
    expect(en.resolve?.("setup.mdx")).toBe("en/setup.mdx");
    const fr = localizedSource(files, options("fr", "dir"));
    expect(paths(fr)).toEqual(["index.mdx", "meta.json", "setup.mdx"]);
    expect(fr.read("index.mdx")).toBe("accueil");
    expect(fr.read("setup.mdx")).toBe("setup");
    expect(fr.languageOf("setup.mdx")).toBe("en");
  });
});

describe("a localized loader", () => {
  it("links pages under the language's prefix and keeps real paths", () => {
    const source = localizedSource(
      memorySource({ "index.mdx": "# Home", "setup.mdx": "# Setup", "setup.fr.mdx": "# Installer" }),
      options("fr", "dot")
    );
    const docs = createLoader(source, { baseUrl: "/fr/docs" });
    const setup = docs.getPage(["setup"]);
    expect(setup?.href).toBe("/fr/docs/setup");
    expect(setup?.path).toBe("setup.fr.mdx");
    expect(setup?.language).toBe("fr");
    expect(docs.getPage([])?.language).toBe("en");
  });
});
