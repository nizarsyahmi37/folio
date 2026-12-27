import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { readCollection } from "./collection";
import { entrySchema, parseWith, postSchema } from "./schema";

let dir: string;
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

function folder(files: Record<string, string>) {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "folio-collection-"));
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return dir;
}

describe("readCollection", () => {
  it("reads .md and .mdx files in the folder, not below it", () => {
    const entries = readCollection(
      folder({
        "hello.mdx": "---\ntitle: Hello\ndate: 2026-12-01\nauthor: Ada\ntags: [news]\n---\n\nHi.",
        "notes.md": "---\ntitle: Notes\ndate: 2026-11-01\nauthors: [Ada, Grace]\n---\n",
        "skip.txt": "nope",
        "nested/deep.mdx": "---\ntitle: Deep\ndate: 2026-10-01\n---\n",
      }),
      postSchema
    ).sort((a, b) => a.slug.localeCompare(b.slug));
    expect(entries.map((e) => e.slug)).toEqual(["hello", "notes"]);
    expect(entries[0].frontmatter).toMatchObject({ title: "Hello", author: ["Ada"], tags: ["news"] });
    expect(entries[0].frontmatter.date.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(entries[0].content.trim()).toBe("Hi.");
    expect(entries[1].frontmatter.authors).toEqual(["Ada", "Grace"]);
  });

  it("is empty when the folder does not exist", () => {
    dir = path.join(os.tmpdir(), "folio-missing-collection");
    expect(readCollection(dir, postSchema)).toEqual([]);
  });

  it("names the file and field when frontmatter is wrong", () => {
    const root = folder({ "bad.mdx": "---\ntitle: Bad\ndate: someday\n---\n" });
    expect(() => readCollection(root, entrySchema)).toThrow(/Invalid frontmatter in .*bad\.mdx:\n {2}- date: Expected a date/);
  });
});

describe("schemas", () => {
  it("accepts a changelog entry with a version and keeps unknown fields", () => {
    const entry = parseWith(entrySchema, { title: "1.0", date: "2026-12-01", version: "1.0.0", extra: 1 }, "x.mdx");
    expect(entry).toMatchObject({ title: "1.0", version: "1.0.0", extra: 1 });
  });

  it("requires a title and a date", () => {
    expect(() => parseWith(postSchema, {}, "x.mdx")).toThrow(/title[^]*date/);
  });
});
