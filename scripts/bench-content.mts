/**
 * Times the parts of a build Folio controls on a generated set of pages:
 * reading them (the loader), the search index, and compiling the MDX,
 * first with an empty compile cache and then with a full one.
 *
 *   npm run bench:content                 # 1,000 pages
 *   npm run bench:content -- --pages=200
 *
 * Writes nothing to the project: the pages and the cache go to a
 * temporary folder.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const pages = Number(process.argv.find((arg) => arg.startsWith("--pages="))?.split("=")[1] ?? 1000);
const root = fs.mkdtempSync(path.join(os.tmpdir(), "folio-bench-"));
const docs = path.join(root, "docs");
process.env.FOLIO_CACHE_DIR = path.join(root, "cache");
process.env.FOLIO_MDX_CACHE = "1";

function page(i: number): string {
  return `---
title: Page ${i}
description: A generated page for timing builds.
---

Intro paragraph for page ${i}, with **bold**, _emphasis_ and a [link](/docs).

## Install

\`\`\`ts title="setup.ts"
import { createClient } from "./client";

export const client = createClient({ retries: ${i % 5}, timeout: 30_000 });
\`\`\`

## Options

| Option | Type | Default |
| --- | --- | --- |
| \`retries\` | \`number\` | \`3\` |
| \`timeout\` | \`number\` | \`30000\` |

> [!TIP]
> Callouts work in generated pages too.

## Steps

1. Read the page.
2. Change something.
3. Read it again.

### Notes

${"Some text that makes the section long enough to index. ".repeat(12)}
`;
}

const folders = Math.max(1, Math.ceil(pages / 50));
fs.mkdirSync(docs, { recursive: true });
fs.writeFileSync(path.join(docs, "index.mdx"), "---\ntitle: Bench\n---\n\nHome.\n");
for (let i = 0; i < pages; i++) {
  const dir = path.join(docs, `section-${i % folders}`);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `page-${i}.mdx`), page(i));
}

const { FileSystemSource } = await import("../lib/source/fs");
const { createLoader } = await import("../lib/source/loader");
const { buildSearchIndex } = await import("../lib/search/build-index");
const { compileMdx } = await import("../lib/mdx/compile-code");

async function time<T>(label: string, run: () => Promise<T> | T): Promise<{ label: string; ms: number; result: T }> {
  const start = performance.now();
  const result = await run();
  return { label, ms: performance.now() - start, result };
}

const loaded = await time("Read pages (loader)", () => createLoader(new FileSystemSource(docs)));
const all = loaded.result.pages;
const search = await time("Search index", () => buildSearchIndex(all));
const compileAll = () => Promise.all(all.map((doc) => compileMdx(doc.content, doc.filePath)));
// One page first, so loading shiki and the plugins is not counted per page.
await compileMdx(all[0].content, all[0].filePath);
const cold = await time("Compile MDX, empty cache", compileAll);
const warm = await time("Compile MDX, full cache", compileAll);

const rows = [loaded, search, cold, warm];
console.log(`\n${all.length} pages, Node ${process.version}, ${os.cpus().length} CPUs\n`);
for (const { label, ms } of rows) {
  console.log(`${label.padEnd(28)} ${(ms / 1000).toFixed(2).padStart(7)} s  ${(ms / all.length).toFixed(2).padStart(7)} ms/page`);
}
console.log(`\nThe compile cache made compiling ${(cold.ms / Math.max(warm.ms, 1)).toFixed(0)}× faster.`);
fs.rmSync(root, { recursive: true, force: true });
