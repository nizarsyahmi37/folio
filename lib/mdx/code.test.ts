import { describe, expect, it } from "vitest";
import { codeThemes, CODE_BACKGROUNDS, contrast, ensureContrast } from "./code-themes";
import { parseCodeMeta } from "./rehype-code";

describe("parseCodeMeta", () => {
  it("reads quoted and bare titles", () => {
    expect(parseCodeMeta('title="lib/a.ts" {1,3}')).toEqual({ title: "lib/a.ts", lineNumbers: false });
    expect(parseCodeMeta("title='b c.js'")).toEqual({ title: "b c.js", lineNumbers: false });
    expect(parseCodeMeta("title=app.ts lineNumbers")).toEqual({ title: "app.ts", lineNumbers: true });
  });

  it("returns nothing for an empty meta string", () => {
    expect(parseCodeMeta("")).toEqual({ title: undefined, lineNumbers: false });
  });
});

describe("code themes", () => {
  it("raises low-contrast colors to 7:1 and leaves good ones alone", () => {
    const fixed = ensureContrast("#999999", CODE_BACKGROUNDS.light);
    expect(contrast(fixed, CODE_BACKGROUNDS.light)).toBeGreaterThanOrEqual(7);
    expect(ensureContrast("#000000", CODE_BACKGROUNDS.light)).toBe("#000000");
    expect(contrast(ensureContrast("#555555", CODE_BACKGROUNDS.dark), CODE_BACKGROUNDS.dark)).toBeGreaterThanOrEqual(7);
  });

  it("tunes every token color of both themes", () => {
    for (const [name, theme] of Object.entries(codeThemes)) {
      const bg = CODE_BACKGROUNDS[name as keyof typeof CODE_BACKGROUNDS];
      for (const rule of theme.tokenColors ?? []) {
        const fg = rule.settings?.foreground;
        if (fg) expect(contrast(fg, bg), `${name} ${fg}`).toBeGreaterThanOrEqual(7);
      }
    }
  });
});
