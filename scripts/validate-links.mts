/**
 * Checks the links in content/docs, content/blog and content/changelog:
 * every internal link must reach a page (or another route of the app, or a
 * file in public/), and every #anchor a heading or `id` on that page. `--external` also requests external URLs.
 *
 *   npm run validate-links [-- --external]
 */
import fs from "node:fs";
import path from "node:path";
import { getAllPosts, getTags } from "../lib/blog";
import { getChangelog } from "../lib/changelog";
import { getAllDocs, isFallback } from "../lib/docs";
import { i18n } from "../lib/i18n";
import { checkExternal, collectLinks, validateLinks, type PageLinks } from "../lib/mdx/links";
import { ASSET_ROOTS, IMAGE_EXTENSIONS } from "../lib/mdx/remark-image";
import { listFiles } from "../lib/static-files";

const root = process.cwd();

/** App routes without dynamic segments, e.g. `/`, `/dashboard`. */
function appRoutes(dir: string, prefix = ""): string[] {
  const routes: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      if (/^(page|route)(\.(server|export))?\.(tsx?|jsx?|mdx)$/.test(entry.name)) routes.push(prefix || "/");
      continue;
    }
    const name = entry.name;
    if (name.startsWith("_") || name.startsWith("[") || name.startsWith("@")) continue;
    // Route groups `(name)` do not add a segment.
    const next = name.startsWith("(") ? prefix : `${prefix}/${name}`;
    routes.push(...appRoutes(path.join(dir, name), next));
  }
  return routes;
}

const routes = new Set<string>([
  ...appRoutes(path.join(root, "app")),
  ...listFiles(path.join(root, "public"), new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".svg", ".ico", ".txt", ".xml", ".json", ".pdf", ".webmanifest"])).map((s) => `/${s.join("/")}`),
  ...ASSET_ROOTS.flatMap(({ dir, prefix }) => listFiles(dir, IMAGE_EXTENSIONS).map((s) => `${prefix}/${s.join("/")}`)),
  ...getTags().map((tag) => `/blog/tags/${tag.slug}`),
]);

const page = (href: string, filePath: string, content: string) => ({
  href,
  filePath: path.relative(root, filePath),
  links: collectLinks(content, filePath),
});

// The changelog is one page: its anchors are the entries' ids and headings.
const changelog = getChangelog().map((entry) => ({ entry, ...page("/changelog", entry.filePath, entry.content) }));
const changelogLinks: PageLinks = {
  ids: new Set(changelog.flatMap(({ entry, links }) => [entry.id, ...links.ids])),
  links: [],
};

// Translations: each language's own pages are checked. Untranslated pages
// (shown from the default language) are only link targets.
const translated = i18n.languages
  .filter((lang) => lang !== i18n.defaultLanguage)
  .flatMap((lang) => getAllDocs(lang).pages.map((doc) => ({ doc, fallback: isFallback(doc, lang) })));

const pages = [
  // Drafts and pages with `access` too: links to them are fine.
  ...getAllDocs().pages.map((doc) => page(doc.href, doc.filePath, doc.content)),
  ...translated.filter((t) => !t.fallback).map(({ doc }) => page(doc.href, doc.filePath, doc.content)),
  ...getAllPosts().map((post) => page(post.href, post.filePath, post.content)),
];
const targets = translated
  .filter((t) => t.fallback)
  .map(({ doc }) => {
    const { ids } = collectLinks(doc.content, doc.filePath);
    return { href: doc.href, filePath: path.relative(root, doc.filePath), links: { ids, links: [] } };
  });
const checked = [
  ...pages,
  ...targets,
  { href: "/changelog", filePath: "content/changelog", links: changelogLinks },
  // Each entry checks its own links, resolved against the shared page.
  ...changelog.map(({ filePath, links }) => ({ href: "/changelog", filePath, links: { ids: changelogLinks.ids, links: links.links } })),
];

const problems = validateLinks(checked, routes);
for (const p of problems) console.error(`✗ ${p.page}${p.line ? `:${p.line}` : ""}  ${p.url}  (${p.reason})`);

let externalFailures = 0;
if (process.argv.includes("--external")) {
  const external = checked.flatMap((p) => p.links.links.map((l) => l.url)).filter((u) => /^https?:\/\//.test(u));
  const failed = await checkExternal(external);
  for (const f of failed) console.error(`✗ ${f.url}  (${f.reason})`);
  externalFailures = failed.length;
  console.log(`Checked ${new Set(external).size} external links.`);
}

const count = checked.reduce((n, p) => n + p.links.links.length, 0);
const files = pages.length + changelog.length;
if (problems.length || externalFailures) {
  console.error(`\n${problems.length + externalFailures} broken link(s) in ${files} files.`);
  process.exit(1);
}
console.log(`✓ ${count} links in ${files} files are valid.`);
