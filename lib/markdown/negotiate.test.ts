import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "@/lib/i18n";
import { markdownRewrite, prefersMarkdown } from "./negotiate";

describe("prefersMarkdown", () => {
  it("is true only when text/markdown ranks at least as high as HTML", () => {
    expect(prefersMarkdown("text/markdown")).toBe(true);
    expect(prefersMarkdown("text/markdown, text/html;q=0.9")).toBe(true);
    expect(prefersMarkdown("text/markdown;q=0.5, text/html")).toBe(false);
    expect(prefersMarkdown("text/html,application/xhtml+xml,*/*;q=0.8")).toBe(false);
    expect(prefersMarkdown("*/*")).toBe(false);
    expect(prefersMarkdown(null)).toBe(false);
  });
});

describe("markdownRewrite", () => {
  it("serves .md URLs as Markdown", () => {
    expect(markdownRewrite("/docs.md", null)).toBe("/llms.md");
    expect(markdownRewrite("/docs/a/b.md", null)).toBe("/llms.md/a/b");
  });

  it("serves pages as Markdown when asked for it", () => {
    expect(markdownRewrite("/docs", "text/markdown")).toBe("/llms.md");
    expect(markdownRewrite("/docs/a/", "text/markdown")).toBe("/llms.md/a");
    expect(markdownRewrite("/docs/a", "text/html")).toBeNull();
    expect(markdownRewrite("/docs-assets/x.png", "text/markdown")).toBeNull();
  });
});

describe("markdownRewrite with translations", () => {
  const languages = i18n.languages;
  afterEach(() => {
    i18n.languages = languages;
  });

  it("keeps the language in the Markdown route", () => {
    i18n.languages = ["en", "fr"];
    expect(markdownRewrite("/fr/docs.md", null)).toBe("/llms.md/fr");
    expect(markdownRewrite("/fr/docs/a/b.md", null)).toBe("/llms.md/fr/a/b");
    expect(markdownRewrite("/fr/docs/a", "text/markdown")).toBe("/llms.md/fr/a");
    expect(markdownRewrite("/docs/a.md", null)).toBe("/llms.md/a");
    expect(markdownRewrite("/de/docs/a.md", null)).toBeNull();
  });
});
