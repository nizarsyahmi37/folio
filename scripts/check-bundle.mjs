#!/usr/bin/env node
// Checks how much JavaScript key pages load, against bundle-budget.json.
// Run after `npm run build`:
//
//   npm run check:bundle            check every page against its budget
//   npm run check:bundle -- --json  print the sizes as JSON
//
// A page's JavaScript is every chunk its prerendered HTML loads: the
// <script> tags and the client components its React payload names. Code
// loaded later with import() (search, Mermaid, KaTeX) is not counted, and
// the check fails if one of those libraries slips into a page's first load.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const appDir = join(root, ".next/server/app");
const budget = JSON.parse(readFileSync(join(root, "bundle-budget.json"), "utf8"));
const asJson = process.argv.includes("--json");

if (!existsSync(appDir)) {
  console.error("check:bundle: no build found. Run `npm run build` first.");
  process.exit(1);
}

/** `/docs/a` → .next/server/app/docs/a.html (or the (site) route group). */
function htmlFor(route) {
  const name = route === "/" ? "index" : route.slice(1);
  for (const dir of [appDir, join(appDir, "(site)")]) {
    const file = join(dir, `${name}.html`);
    if (existsSync(file)) return file;
  }
  return undefined;
}

const sizes = new Map();
function chunkSize(path) {
  if (!sizes.has(path)) {
    const file = join(root, ".next", path.replace(/^\/_next\//, ""));
    if (!existsSync(file)) return { raw: 0, gzip: 0, text: "" };
    const bytes = readFileSync(file);
    sizes.set(path, { raw: bytes.length, gzip: gzipSync(bytes, { level: 9 }).length, text: bytes.toString("utf8") });
  }
  return sizes.get(path);
}

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} kB`;
let failed = false;
const results = [];

for (const [route, limitKb] of Object.entries(budget.routes ?? {})) {
  const html = htmlFor(route);
  if (!html) {
    console.log(`✗ ${route}: no prerendered page in .next/server/app`);
    failed = true;
    continue;
  }
  const source = readFileSync(html, "utf8");
  // Chunk URLs appear in script tags and, escaped, in the inline payload.
  const chunks = [...new Set([...source.matchAll(/\/_next\/static\/[\w\-./~]+?\.js/g)].map((m) => m[0]))];
  let raw = 0;
  let gzip = 0;
  const lazyFound = [];
  for (const chunk of chunks) {
    const size = chunkSize(chunk);
    raw += size.raw;
    gzip += size.gzip;
    for (const [library, marker] of Object.entries(budget.lazy ?? {})) {
      if (size.text.includes(marker)) lazyFound.push(`${library} (${chunk})`);
    }
  }
  const over = gzip > limitKb * 1024;
  if (over || lazyFound.length) failed = true;
  results.push({ route, chunks: chunks.length, raw, gzip, budget: limitKb * 1024, lazyFound });
  if (!asJson) {
    console.log(
      `${over || lazyFound.length ? "✗" : "✓"} ${route}: ${kb(gzip)} gzipped (${kb(raw)} raw, ${chunks.length} chunks), budget ${limitKb} kB`
    );
    for (const found of lazyFound) console.log(`  ✗ loads ${found} up front; it should be imported when needed`);
  }
}

if (asJson) console.log(JSON.stringify(results, null, 2));
if (failed) {
  console.error(
    "\ncheck:bundle: a page loads more JavaScript than bundle-budget.json allows. Load the new code with import() or next/dynamic, or raise the budget on purpose."
  );
  process.exit(1);
}
if (!asJson) console.log("\n✓ Every page is within its JavaScript budget.");
