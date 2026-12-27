/**
 * Checks the links in content/docs: every internal link must reach a page
 * (or another route of the app, or a file in public/), and every #anchor a
 * heading or `id` on that page. `--external` also requests external URLs.
 *
 *   npm run validate-links [-- --external]
 */
import fs from "node:fs";
import path from "node:path";
import { getDocs } from "../lib/docs";
import { checkExternal, collectLinks, validateLinks } from "../lib/mdx/links";
import { CONTENT_ASSET_PREFIX, CONTENT_DIR } from "../lib/mdx/remark-image";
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
  ...listFiles(CONTENT_DIR, new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".svg"])).map((s) => `${CONTENT_ASSET_PREFIX}/${s.join("/")}`),
]);

const pages = getDocs().pages.map((page) => ({
  href: page.href,
  filePath: path.relative(root, page.filePath),
  links: collectLinks(page.content, page.filePath),
}));

const problems = validateLinks(pages, routes);
for (const p of problems) console.error(`✗ ${p.page}${p.line ? `:${p.line}` : ""}  ${p.url}  (${p.reason})`);

let externalFailures = 0;
if (process.argv.includes("--external")) {
  const external = pages.flatMap((p) => p.links.links.map((l) => l.url)).filter((u) => /^https?:\/\//.test(u));
  const failed = await checkExternal(external);
  for (const f of failed) console.error(`✗ ${f.url}  (${f.reason})`);
  externalFailures = failed.length;
  console.log(`Checked ${new Set(external).size} external links.`);
}

const count = pages.reduce((n, p) => n + p.links.links.length, 0);
if (problems.length || externalFailures) {
  console.error(`\n${problems.length + externalFailures} broken link(s) in ${pages.length} pages.`);
  process.exit(1);
}
console.log(`✓ ${count} links in ${pages.length} pages are valid.`);
