import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { mdxCacheEnabled, mdxCacheKey, readMdxCache, writeMdxCache } from "./mdx-cache";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "folio-mdx-cache-"));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

describe("the compiled MDX cache", () => {
  it("is off in tests", () => {
    expect(mdxCacheEnabled()).toBe(false);
  });

  it("keys pages by text, path and the content of what they include", () => {
    const include = path.join(dir, "snippet.mdx");
    fs.writeFileSync(include, "one");
    const key = mdxCacheKey("# Page", "content/docs/a.mdx", [include]);
    expect(mdxCacheKey("# Page", "content/docs/a.mdx", [include])).toBe(key);
    expect(mdxCacheKey("# Page!", "content/docs/a.mdx", [include])).not.toBe(key);
    expect(mdxCacheKey("# Page", "content/docs/b.mdx", [include])).not.toBe(key);
    fs.writeFileSync(include, "two");
    expect(mdxCacheKey("# Page", "content/docs/a.mdx", [include])).not.toBe(key);
  });

  it("reads back what it wrote", () => {
    const key = `test-${process.pid}-${Date.now()}`;
    expect(readMdxCache(key)).toBeNull();
    writeMdxCache(key, { code: "return 1", math: false });
    expect(readMdxCache(key)).toEqual({ code: "return 1", math: false });
    fs.rmSync(path.join(process.env.FOLIO_CACHE_DIR ?? path.join(process.cwd(), ".folio-cache"), "mdx", key.slice(0, 2), `${key}.json`), { force: true });
  });
});
