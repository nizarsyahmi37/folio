import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "folio-editor-"));
const docs = path.join(root, "docs");
vi.mock("@/lib/source/root", () => ({ contentDir: () => docs, setContentDir: () => {}, onContentDirChange: () => {} }));
vi.mock("@/lib/blog", () => ({ BLOG_DIR: path.join(root, "blog") }));
vi.mock("@/lib/changelog", () => ({ CHANGELOG_DIR: path.join(root, "changelog") }));

const { contentFile, createPage, editablePages, fingerprint, listImages, newPageSource, readSource, saveSource } = await import("./files");
const { editorEnabled } = await import("./enabled");

beforeAll(() => {
  for (const dir of ["docs/guides/images", "blog/images", "changelog"]) fs.mkdirSync(path.join(root, dir), { recursive: true });
  fs.writeFileSync(path.join(docs, "a.mdx"), "---\ntitle: A\n---\n\n# A\n");
  fs.writeFileSync(path.join(docs, "logo.svg"), "<svg/>");
  fs.writeFileSync(path.join(docs, "guides/images/my diagram.png"), "");
  fs.writeFileSync(path.join(docs, "guides/notes.txt"), "");
  fs.writeFileSync(path.join(root, "blog/old.mdx"), "---\ntitle: Old\ndate: 2026-01-01\n---\n");
  fs.writeFileSync(path.join(root, "blog/new.mdx"), "---\ntitle: New\ndate: 2026-06-01\ndraft: true\n---\n");
  fs.writeFileSync(path.join(root, "blog/broken.mdx"), "---\ntitle: [unclosed\n---\n");
  fs.writeFileSync(path.join(root, "blog/images/cover.webp"), "");
});
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

describe("which files the editor may touch", () => {
  it("allows Markdown and MDX in content/docs, and directly in content/blog and content/changelog", () => {
    expect(contentFile("docs/a.mdx")).toBe(path.join(docs, "a.mdx"));
    expect(contentFile("docs/guides/setup.md")).toBe(path.join(docs, "guides/setup.md"));
    expect(contentFile("blog/hello.mdx")).toBe(path.join(root, "blog/hello.mdx"));
    expect(contentFile("changelog/1-0-0.md")).toBe(path.join(root, "changelog/1-0-0.md"));
  });

  it("refuses anything else", () => {
    for (const bad of [
      "a.mdx",
      "docs/../package.json",
      "docs/../blog/a.mdx",
      "docs/guides/../../x.mdx",
      "/etc/passwd.mdx",
      "docs//etc/passwd.mdx",
      "docs/C:\\x.mdx",
      "docs/a.ts",
      "docs/.hidden/a.mdx",
      "docs/a\0.mdx",
      "blog/2026/post.mdx",
      "pages/a.mdx",
      "docs/",
      "",
    ]) {
      expect(contentFile(bad), bad).toBeNull();
    }
  });

  it("is off outside `npm run edit`", () => {
    expect(editorEnabled()).toBe(false);
  });
});

describe("saving", () => {
  it("writes exactly the text, and refuses when the file changed on disk", () => {
    const opened = readSource("docs/a.mdx")!;
    const mine = `${opened}\nNo trailing newline`;
    fs.writeFileSync(path.join(docs, "a.mdx"), `${opened}Changed elsewhere.\n`);
    expect(saveSource("docs/a.mdx", mine, fingerprint(opened))).toMatchObject({ ok: false, conflict: true });
    expect(saveSource("docs/a.mdx", mine, null, true)).toEqual({ ok: true, fingerprint: fingerprint(mine) });
    expect(readSource("docs/a.mdx")).toBe(mine);
  });

  it("creates new pages once", () => {
    expect(createPage("docs/guides/new.mdx", "New: page")).toEqual({ ok: true });
    expect(readSource("docs/guides/new.mdx")).toBe('---\ntitle: "New: page"\n---\n\n# New: page\n\nStart writing here.\n');
    expect(createPage("docs/guides/new.mdx", "Again")).toMatchObject({ ok: false });
    expect(createPage("docs/../escape.mdx", "No")).toMatchObject({ ok: false });
    expect(createPage("blog/sub/post.mdx", "No")).toMatchObject({ ok: false, error: expect.stringContaining("subfolders") });
  });

  it("starts posts and entries with today's date and no heading, since their page shows the title", () => {
    const day = new Date(2026, 11, 31, 10);
    expect(newPageSource("blog", "Hello", day)).toBe('---\ntitle: "Hello"\ndate: 2026-12-31\n---\n\nStart writing here.\n');
    expect(newPageSource("changelog", "", day)).toBe('---\ntitle: "New entry"\ndate: 2026-12-31\n---\n\nStart writing here.\n');
    expect(createPage("changelog/1-0-0.mdx", "One")).toEqual({ ok: true });
    expect(readSource("changelog/1-0-0.mdx")).toMatch(/^---\ntitle: "One"\ndate: \d{4}-\d{2}-\d{2}\n---\n/);
  });
});

describe("listing", () => {
  it("lists posts newest first, broken ones by file name", () => {
    const posts = editablePages().filter((page) => page.collection === "blog");
    expect(posts.map((p) => [p.path, p.title, p.href, p.draft])).toEqual([
      ["blog/new.mdx", "New", "/blog/new", true],
      ["blog/old.mdx", "Old", "/blog/old", false],
      ["blog/broken.mdx", "broken", "/blog/broken", false],
    ]);
  });

  it("lists the images in the page's own folder, as the page links them", () => {
    expect(listImages("docs/guides/setup.mdx")).toEqual(["./images/my%20diagram.png", "../logo.svg"]);
    expect(listImages("docs/a.mdx")).toEqual(["./guides/images/my%20diagram.png", "./logo.svg"]);
    expect(listImages("blog/old.mdx")).toEqual(["./images/cover.webp"]);
    expect(listImages("docs/../x.mdx")).toEqual([]);
  });
});
