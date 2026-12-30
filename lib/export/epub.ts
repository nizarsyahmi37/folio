import type { Element, Root as HastRoot } from "hast";
import type { Root as MdastRoot } from "mdast";
import { toHtml } from "hast-util-to-html";
import { toHast } from "mdast-util-to-hast";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { remarkHeadings } from "@/lib/mdx/remark-headings";
import { xml } from "@/lib/feed/feed";
import { zip, type ZipFile } from "./zip";

// Builds an EPUB 3 book from Markdown chapters (the same Markdown agents
// get, see lib/markdown/to-markdown.ts), with no dependencies beyond the
// Markdown parser already used by the site.

export type Chapter = {
  title: string;
  /** The page's URL path, e.g. `/docs/getting-started`, for links between chapters. */
  href: string;
  markdown: string;
  lang?: string;
};

export type Book = {
  title: string;
  description?: string;
  author: string;
  lang: string;
  /** A stable id for the book, such as the site URL. */
  id: string;
  /** Absolute URL prefix the Markdown links use, e.g. `https://docs.example.com`. */
  baseUrl: string;
  chapters: Chapter[];
  /**
   * Returns the bytes of an image the Markdown links to, or `null` to leave
   * it out (remote images are shown as links).
   */
  readImage?: (url: string) => { data: Uint8Array; type: string } | null;
  modified?: Date;
};

const IMAGE_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

export function imageType(file: string): string | undefined {
  const ext = file.slice(file.lastIndexOf(".")).toLowerCase();
  return IMAGE_TYPES[ext];
}

// Headings get the same ids as on the site, so `#anchor` links keep working.
const parser = unified().use(remarkParse).use(remarkGfm).use(remarkHeadings);

const STYLE = `body { font-family: serif; line-height: 1.6; margin: 0 1em; }
h1, h2, h3, h4 { font-family: serif; line-height: 1.25; }
pre { white-space: pre-wrap; font-size: 0.85em; background: #f4f1ed; padding: 0.75em; }
code { font-family: monospace; font-size: 0.9em; }
blockquote { margin: 1em 0; padding-left: 1em; border-left: 3px solid #90837b; }
table { border-collapse: collapse; }
th, td { border: 1px solid #90837b; padding: 0.25em 0.5em; text-align: left; }
img { max-width: 100%; }
nav ol { list-style: none; padding-left: 0; }
`;

function chapterFile(index: number): string {
  return `chapter-${String(index + 1).padStart(3, "0")}.xhtml`;
}

function xhtmlPage(title: string, lang: string, body: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${xml(lang)}" xml:lang="${xml(lang)}">
<head>
  <meta charset="UTF-8"/>
  <title>${xml(title)}</title>
  <link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body>
${body}
</body>
</html>
`;
}

/** Builds the EPUB file. */
export function buildEpub(book: Book): Buffer {
  const files: ZipFile[] = [];
  const images = new Map<string, { file: string; type: string; data: Uint8Array }>();
  const chapterByHref = new Map(book.chapters.map((c, i) => [c.href, chapterFile(i)]));

  /** A link inside the book for a site URL, or `null` to keep the URL. */
  const internal = (url: string): string | null => {
    const path = url.startsWith(book.baseUrl) ? url.slice(book.baseUrl.length) || "/" : url;
    if (!path.startsWith("/")) return null;
    const [pathname, hash] = path.split("#");
    const file = chapterByHref.get(pathname.replace(/\.md$/, "").replace(/\/$/, "") || "/");
    return file ? (hash ? `${file}#${hash}` : file) : null;
  };

  const image = (url: string): string | null => {
    const existing = images.get(url);
    if (existing) return existing.file;
    const found = book.readImage?.(url);
    if (!found) return null;
    const ext = Object.entries(IMAGE_TYPES).find(([, type]) => type === found.type)?.[0] ?? ".bin";
    const file = `images/image-${images.size + 1}${ext}`;
    images.set(url, { file, type: found.type, data: found.data });
    return file;
  };

  const trees = book.chapters.map((chapter) => {
    const mdast = parser.runSync(parser.parse(chapter.markdown)) as MdastRoot;
    const tree = toHast(mdast) as HastRoot;
    visit(tree, "element", (node: Element, i, parent) => {
      // `> [!NOTE]` (GitHub alerts, from callouts): a bold label instead.
      if (node.tagName === "p" && parent?.type === "element" && parent.tagName === "blockquote") {
        const first = node.children[0];
        const alert = first?.type === "text" ? /^\[!(\w+)\]\s*/.exec(first.value) : null;
        if (first?.type === "text" && alert) {
          first.value = first.value.slice(alert[0].length);
          const label = alert[1][0] + alert[1].slice(1).toLowerCase();
          node.children.unshift({
            type: "element",
            tagName: "strong",
            properties: {},
            children: [{ type: "text", value: label }],
          });
          if (first.value) node.children.splice(1, 0, { type: "element", tagName: "br", properties: {}, children: [] });
        }
      }
      if (node.tagName === "a" && typeof node.properties.href === "string") {
        const target = internal(node.properties.href);
        if (target) node.properties.href = target;
      }
      if (node.tagName === "img" && typeof node.properties.src === "string") {
        const src = node.properties.src;
        const file = image(src);
        if (file) {
          node.properties.src = file;
        } else if (parent && typeof i === "number") {
          // Readers often block remote images: link to it instead.
          const alt = typeof node.properties.alt === "string" && node.properties.alt ? node.properties.alt : "Image";
          parent.children[i] = {
            type: "element",
            tagName: "a",
            properties: { href: src },
            children: [{ type: "text", value: alt }],
          };
        }
      }
    });
    return tree;
  });

  // Every id in each chapter, to check the `#anchor` of links between them.
  const ids = trees.map((tree) => {
    const found = new Set<string>();
    visit(tree, "element", (node: Element) => {
      if (typeof node.properties.id === "string") found.add(node.properties.id);
    });
    return found;
  });
  const idsByFile = new Map(trees.map((_, i) => [chapterFile(i), ids[i]]));

  trees.forEach((tree, index) => {
    const chapter = book.chapters[index];
    visit(tree, "element", (node: Element) => {
      if (node.tagName !== "a" || typeof node.properties.href !== "string") return;
      const href = node.properties.href;
      const hashAt = href.indexOf("#");
      if (hashAt === -1) return;
      const file = href.slice(0, hashAt) || chapterFile(index);
      const known = idsByFile.get(file);
      // An anchor the Markdown has no id for (a tab, say): open the chapter instead.
      if (known && !known.has(href.slice(hashAt + 1))) node.properties.href = file;
    });
    const body = toHtml(tree, {
      closeSelfClosing: true,
      closeEmptyElements: true,
      characterReferences: { useNamedReferences: false },
    });
    files.push({
      path: `OEBPS/${chapterFile(index)}`,
      data: xhtmlPage(chapter.title, chapter.lang ?? book.lang, `<section epub:type="chapter">\n${body}\n</section>`),
    });
  });

  const nav = xhtmlPage(
    book.title,
    book.lang,
    `<nav epub:type="toc" id="toc">
  <h1>Contents</h1>
  <ol>
${book.chapters.map((c, i) => `    <li><a href="${chapterFile(i)}">${xml(c.title)}</a></li>`).join("\n")}
  </ol>
</nav>`
  );

  const ncx = `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head><meta name="dtb:uid" content="${xml(book.id)}"/></head>
  <docTitle><text>${xml(book.title)}</text></docTitle>
  <navMap>
${book.chapters
  .map(
    (c, i) =>
      `    <navPoint id="nav-${i + 1}" playOrder="${i + 1}"><navLabel><text>${xml(c.title)}</text></navLabel><content src="${chapterFile(i)}"/></navPoint>`
  )
  .join("\n")}
  </navMap>
</ncx>
`;

  const modified = (book.modified ?? new Date()).toISOString().replace(/\.\d{3}Z$/, "Z");
  const manifest = [
    `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
    `<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>`,
    `<item id="style" href="style.css" media-type="text/css"/>`,
    ...book.chapters.map(
      (_, i) => `<item id="chapter-${i + 1}" href="${chapterFile(i)}" media-type="application/xhtml+xml"/>`
    ),
    ...[...images.values()].map((img, i) => `<item id="image-${i + 1}" href="${img.file}" media-type="${img.type}"/>`),
  ];
  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id" xml:lang="${xml(book.lang)}">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="book-id">${xml(book.id)}</dc:identifier>
    <dc:title>${xml(book.title)}</dc:title>
    <dc:creator>${xml(book.author)}</dc:creator>
    <dc:language>${xml(book.lang)}</dc:language>${book.description ? `\n    <dc:description>${xml(book.description)}</dc:description>` : ""}
    <meta property="dcterms:modified">${modified}</meta>
    ${accessibilityMetadata(images.size > 0).join("\n    ")}
  </metadata>
  <manifest>
    ${manifest.join("\n    ")}
  </manifest>
  <spine toc="ncx">
    <itemref idref="nav"/>
    ${book.chapters.map((_, i) => `<itemref idref="chapter-${i + 1}"/>`).join("\n    ")}
  </spine>
</package>
`;

  return zip([
    // Must be first and stored, so readers can recognize the file.
    { path: "mimetype", data: "application/epub+zip", store: true },
    {
      path: "META-INF/container.xml",
      data: `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
`,
    },
    { path: "OEBPS/content.opf", data: opf },
    { path: "OEBPS/nav.xhtml", data: nav },
    { path: "OEBPS/toc.ncx", data: ncx },
    { path: "OEBPS/style.css", data: STYLE },
    ...files,
    ...[...images.values()].map((img) => ({ path: `OEBPS/${img.file}`, data: img.data })),
  ]);
}

/**
 * EPUB Accessibility 1.1 metadata (schema.org), so reading apps and stores
 * can tell readers what the book offers: text that can be read aloud or
 * enlarged, a table of contents and headings to move by, alt text on images.
 */
function accessibilityMetadata(hasImages: boolean): string[] {
  const modes = hasImages ? ["textual", "visual"] : ["textual"];
  const features = ["structuralNavigation", "tableOfContents", "readingOrder", "displayTransformability", ...(hasImages ? ["alternativeText"] : [])];
  return [
    ...modes.map((mode) => `<meta property="schema:accessMode">${mode}</meta>`),
    `<meta property="schema:accessModeSufficient">textual</meta>`,
    ...features.map((feature) => `<meta property="schema:accessibilityFeature">${feature}</meta>`),
    `<meta property="schema:accessibilityHazard">none</meta>`,
    `<meta property="schema:accessibilitySummary">Text with headings, a table of contents and text alternatives for images; it can be read aloud and resized.</meta>`,
  ];
}
