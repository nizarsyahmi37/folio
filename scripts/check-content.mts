/**
 * Checks what authors wrote for accessibility problems (lib/mdx/content-a11y.ts):
 * alt text, heading order, link text, captions, frame titles and more, in
 * content/docs, content/blog and content/changelog. Errors fail the build;
 * warnings are things only a person can judge.
 *
 *   npm run check:content [-- --strict]   # --strict fails on warnings too
 */
import path from "node:path";
import { getAllPosts } from "../lib/blog";
import { getChangelog } from "../lib/changelog";
import { getAllDocs, isFallback } from "../lib/docs";
import { i18n } from "../lib/i18n";
import { checkContent, type ContentProblem } from "../lib/mdx/content-a11y";

const root = process.cwd();
const strict = process.argv.includes("--strict");

type Page = { filePath: string; content: string; ignore?: string[] };

const docs: Page[] = i18n.languages.flatMap((lang) =>
  getAllDocs(lang)
    .pages.filter((doc) => lang === i18n.defaultLanguage || !isFallback(doc, lang))
    .map((doc) => ({ filePath: doc.filePath, content: doc.content, ignore: doc.frontmatter.a11yIgnore }))
);
const unique = new Map<string, Page>();
for (const page of [
  ...docs,
  ...getAllPosts().map((post) => ({ filePath: post.filePath, content: post.content })),
  ...getChangelog().map((entry) => ({ filePath: entry.filePath, content: entry.content })),
]) {
  unique.set(page.filePath, page);
}

let errors = 0;
let warnings = 0;
for (const page of unique.values()) {
  const file = path.relative(root, page.filePath);
  let problems: ContentProblem[];
  try {
    problems = checkContent(page.content, page.filePath, { ignore: page.ignore });
  } catch (error) {
    console.error(`✗ ${file}  could not be read: ${(error as Error).message}`);
    errors++;
    continue;
  }
  for (const p of problems) {
    const mark = p.level === "error" ? "✗" : "!";
    const print = p.level === "error" ? console.error : console.warn;
    print(`${mark} ${file}${p.line ? `:${p.line}` : ""}  ${p.message}  [${p.rule}, WCAG ${p.wcag}]\n    ${p.fix}`);
    if (p.level === "error") errors++;
    else warnings++;
  }
}

const summary = `${unique.size} files: ${errors} error(s), ${warnings} warning(s).`;
if (errors || (strict && warnings)) {
  console.error(`\n${summary} Fix them, or accept one with {/* a11y-ignore rule-id */} on the line before it.`);
  process.exit(1);
}
console.log(`✓ Content accessibility: ${summary}`);
