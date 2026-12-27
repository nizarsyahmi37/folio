import { describe, expect, it } from "vitest";
import { buildEpub, imageType } from "./epub";
import { unzip } from "./test-unzip";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

function book() {
  const out = buildEpub({
    title: "Docs & more",
    author: "Folio",
    lang: "en",
    id: "https://docs.test",
    baseUrl: "https://docs.test",
    modified: new Date("2026-12-01T00:00:00Z"),
    chapters: [
      {
        title: "Intro",
        href: "/docs",
        markdown:
          "# Intro\n\nSee [setup](https://docs.test/docs/setup.md#install) and [elsewhere](https://example.com). [Tab](https://docs.test/docs/setup#a-tab), [here](#intro), [gone](#nowhere).\n\n> [!NOTE]\n> Read this.\n\n![Logo](/docs-assets/logo.png)\n\n![Remote](https://example.com/a.png)",
      },
      { title: "Setup", href: "/docs/setup", markdown: "# Setup\n\n## Install\n\nIf a < b & c.\n\n<script>x</script>" },
    ],
    readImage: (url) => (url === "/docs-assets/logo.png" ? { data: PNG, type: "image/png" } : null),
  });
  return new Map(unzip(out).map((e) => [e.path, e]));
}

describe("buildEpub", () => {
  it("starts with an uncompressed mimetype and has the package files", () => {
    const files = book();
    const [first] = files.values();
    expect(first.path).toBe("mimetype");
    expect(first.method).toBe(0);
    expect(first.data.toString()).toBe("application/epub+zip");
    for (const path of [
      "META-INF/container.xml",
      "OEBPS/content.opf",
      "OEBPS/nav.xhtml",
      "OEBPS/toc.ncx",
      "OEBPS/chapter-001.xhtml",
      "OEBPS/chapter-002.xhtml",
    ]) {
      expect(files.has(path), path).toBe(true);
    }
  });

  it("points site links at chapters and keeps other links", () => {
    const intro = book().get("OEBPS/chapter-001.xhtml")!.data.toString();
    expect(intro).toContain('href="chapter-002.xhtml#install"');
    expect(intro).toContain('href="https://example.com"');
  });

  it("gives headings ids and drops anchors a chapter does not have", () => {
    const files = book();
    const intro = files.get("OEBPS/chapter-001.xhtml")!.data.toString();
    expect(files.get("OEBPS/chapter-002.xhtml")!.data.toString()).toContain('<h2 id="install">Install</h2>');
    expect(intro).toContain('<a href="chapter-002.xhtml">Tab</a>');
    expect(intro).toContain('<a href="#intro">here</a>');
    expect(intro).toContain('<a href="chapter-001.xhtml">gone</a>');
  });

  it("turns GitHub alerts into a label", () => {
    const intro = book().get("OEBPS/chapter-001.xhtml")!.data.toString();
    expect(intro).toContain("<strong>Note</strong>");
    expect(intro).not.toContain("[!NOTE]");
  });

  it("embeds local images and links remote ones", () => {
    const files = book();
    const intro = files.get("OEBPS/chapter-001.xhtml")!.data.toString();
    expect(intro).toMatch(/<img src="images\/image-1\.png" alt="Logo"/);
    expect(intro).toContain('<a href="https://example.com/a.png">Remote</a>');
    expect([...files.get("OEBPS/images/image-1.png")!.data]).toEqual([...PNG]);
    expect(files.get("OEBPS/content.opf")!.data.toString()).toContain('media-type="image/png"');
  });

  it("escapes text and leaves raw HTML out", () => {
    const files = book();
    const setup = files.get("OEBPS/chapter-002.xhtml")!.data.toString();
    expect(setup).toContain("If a &#x3C; b &#x26; c.");
    // Raw HTML is left out.
    expect(setup).not.toContain("<script");
    expect(files.get("OEBPS/content.opf")!.data.toString()).toContain("Docs &amp; more");
    expect(files.get("OEBPS/nav.xhtml")!.data.toString()).toContain('<a href="chapter-002.xhtml">Setup</a>');
  });
});

describe("imageType", () => {
  it("knows common image types by extension", () => {
    expect(imageType("a/b.PNG")).toBe("image/png");
    expect(imageType("a.jpeg")).toBe("image/jpeg");
    expect(imageType("a.svg")).toBe("image/svg+xml");
    expect(imageType("a.txt")).toBeUndefined();
  });
});
