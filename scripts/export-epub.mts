/**
 * Writes the docs as an EPUB book, one chapter per page in reading order,
 * from the same Markdown agents get. Images in content/ and public/ are
 * included; remote images become links.
 *
 *   npm run export:epub [-- --out docs.epub]
 *
 * Set NEXT_PUBLIC_SITE_URL (or put it in .env.local) so links to pages
 * outside the book point at the live site.
 */
import fs from "node:fs";
import path from "node:path";

for (const file of [".env.local", ".env"]) {
  if (fs.existsSync(file)) process.loadEnvFile(file);
}

const { getDocs } = await import("../lib/docs");
const { readingOrder, siteOrigin } = await import("../lib/markdown/llms");
const { pageToMarkdown } = await import("../lib/markdown/to-markdown");
const { ASSET_ROOTS } = await import("../lib/mdx/remark-image");
const { siteConfig } = await import("../lib/site-config");
const { buildEpub, imageType } = await import("../lib/export/epub");

const args = process.argv.slice(2);
const outArg = args.indexOf("--out");
const slug = siteConfig.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "docs";
const out = path.resolve(outArg !== -1 && args[outArg + 1] ? args[outArg + 1] : `${slug}-docs.epub`);

const baseUrl = siteOrigin(siteConfig.url);
const docs = getDocs();
const pages = readingOrder(docs.flat, docs.pages);

const chapters = await Promise.all(
  pages.map(async (page) => ({
    title: page.frontmatter.title,
    href: page.href,
    lang: page.frontmatter.lang,
    markdown: await pageToMarkdown(
      {
        title: page.frontmatter.title,
        description: page.frontmatter.description,
        content: page.content,
        filePath: page.filePath,
      },
      baseUrl
    ),
  }))
);

/** An image on this site, read from content/ or public/. */
function readImage(url: string) {
  if (!url.startsWith(baseUrl + "/")) return null;
  const pathname = decodeURIComponent(url.slice(baseUrl.length).split(/[?#]/)[0]);
  const root = ASSET_ROOTS.find(({ prefix }) => pathname.startsWith(prefix + "/"));
  const base = root ? root.dir : path.join(process.cwd(), "public");
  const file = path.resolve(base, "." + (root ? pathname.slice(root.prefix.length) : pathname));
  const type = imageType(file);
  if (!type || !file.startsWith(base + path.sep) || !fs.existsSync(file)) return null;
  return { data: fs.readFileSync(file), type };
}

const epub = buildEpub({
  title: siteConfig.name,
  description: siteConfig.description,
  author: siteConfig.name,
  lang: "en",
  id: baseUrl + "/docs",
  baseUrl,
  chapters,
  readImage,
});

fs.writeFileSync(out, epub);
console.log(`✓ ${chapters.length} pages → ${path.relative(process.cwd(), out) || out} (${Math.round(epub.length / 1024)} KB)`);
