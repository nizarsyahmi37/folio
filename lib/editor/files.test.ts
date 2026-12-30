import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "folio-editor-"));
vi.mock("@/lib/source/root", () => ({ contentDir: () => root, setContentDir: () => {}, onContentDirChange: () => {} }));

const { contentFile, createPage, fingerprint, readSource, saveSource } = await import("./files");
const { editorEnabled } = await import("./enabled");

beforeAll(() => fs.writeFileSync(path.join(root, "a.mdx"), "---\ntitle: A\n---\n\n# A\n"));
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

describe("which files the editor may touch", () => {
  it("allows Markdown and MDX inside content/docs", () => {
    expect(contentFile("a.mdx")).toBe(path.join(root, "a.mdx"));
    expect(contentFile("guides/setup.md")).toBe(path.join(root, "guides/setup.md"));
  });

  it("refuses anything else", () => {
    for (const bad of ["../package.json", "../a.mdx", "guides/../../x.mdx", "/etc/passwd.mdx", "C:\\x.mdx", "a.ts", ".hidden/a.mdx", "a\0.mdx", ""]) {
      expect(contentFile(bad), bad).toBeNull();
    }
  });

  it("is off outside `npm run edit`", () => {
    expect(editorEnabled()).toBe(false);
  });
});

describe("saving", () => {
  it("writes exactly the text, and refuses when the file changed on disk", () => {
    const opened = readSource("a.mdx")!;
    const mine = `${opened}\nNo trailing newline`;
    fs.writeFileSync(path.join(root, "a.mdx"), `${opened}Changed elsewhere.\n`);
    expect(saveSource("a.mdx", mine, fingerprint(opened))).toMatchObject({ ok: false, conflict: true });
    expect(saveSource("a.mdx", mine, null, true)).toEqual({ ok: true, fingerprint: fingerprint(mine) });
    expect(readSource("a.mdx")).toBe(mine);
  });

  it("creates new pages once", () => {
    expect(createPage("guides/new.mdx", "New: page")).toEqual({ ok: true });
    expect(readSource("guides/new.mdx")).toBe('---\ntitle: "New: page"\n---\n\n# New: page\n\nStart writing here.\n');
    expect(createPage("guides/new.mdx", "Again")).toMatchObject({ ok: false });
    expect(createPage("../escape.mdx", "No")).toMatchObject({ ok: false });
  });
});
