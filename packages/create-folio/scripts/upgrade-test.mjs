#!/usr/bin/env node
// Checks the three-way merge behind `create-folio upgrade` on small,
// made-up templates and a site with every kind of change.

import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { findRenames, listTemplate, mergePackageJson, similarity, upgradeFiles } from "../lib/merge.mjs";
import { pnpmOverrides, pnpmSettings } from "../lib/pnpm.mjs";

function tree(root, files) {
  for (const [path, text] of Object.entries(files)) {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, typeof text === "string" ? text : JSON.stringify(text, null, 2) + "\n");
  }
  return root;
}

const lines = (...l) => l.join("\n") + "\n";

test("upgradeFiles merges every kind of change", () => {
  const work = mkdtempSync(join(tmpdir(), "folio-upgrade-test-"));
  try {
    const base = tree(join(work, "base"), {
      "_gitignore": "node_modules\n",
      "unchanged.ts": "same\n",
      "untouched.ts": "old\n",
      "edited.ts": lines("a", "b", "c", "d", "e"),
      "clash.ts": lines("one", "two"),
      "gone.ts": "bye\n",
      "gone-edited.ts": "bye\n",
      "deleted-by-you.ts": "old\n",
      "README.md": "Folio\n",
      "content/docs/index.mdx": "Sample\n",
      "package.json": {
        name: "my-folio-docs",
        scripts: { dev: "next dev", lint: "eslint" },
        dependencies: { next: "16.0.0", react: "19.0.0", old: "1.0.0" },
      },
    });
    const next = tree(join(work, "next"), {
      "_gitignore": "node_modules\n.next\n",
      "unchanged.ts": "same\n",
      "untouched.ts": "new\n",
      "edited.ts": lines("a", "b", "c", "d", "E"),
      "clash.ts": lines("one", "TWO from folio"),
      "deleted-by-you.ts": "new\n",
      "added.ts": "hello\n",
      "both-added.ts": "folio's\n",
      "README.md": "Folio, updated\n",
      "content/docs/index.mdx": "New sample\n",
      "content/docs/new-sample.mdx": "Another sample\n",
      "package.json": {
        name: "my-folio-docs",
        scripts: { dev: "next dev", lint: "eslint", build: "next build" },
        dependencies: { next: "16.5.0", react: "19.1.0", added: "2.0.0" },
      },
    });
    const site = tree(join(work, "site"), {
      ".gitignore": "node_modules\n",
      "unchanged.ts": "same\n",
      "untouched.ts": "old\n",
      "edited.ts": lines("A", "b", "c", "d", "e"),
      "clash.ts": lines("one", "two from me"),
      "gone.ts": "bye\n",
      "gone-edited.ts": "bye, edited\n",
      "both-added.ts": "mine\n",
      "README.md": "My docs\n",
      "content/docs/index.mdx": "My own page\n",
      "package.json": {
        name: "acme-docs",
        scripts: { dev: "next dev --turbo", lint: "eslint" },
        dependencies: { next: "16.0.0", react: "19.0.0", old: "1.0.0", mine: "3.0.0" },
      },
    });

    const report = upgradeFiles({ baseDir: base, nextDir: next, siteDir: site, from: "0.1.0", to: "0.2.0" });
    const read = (path) => readFileSync(join(site, path), "utf8");

    assert.equal(read(".gitignore"), "node_modules\n.next\n", "_gitignore maps to .gitignore");
    assert.equal(read("untouched.ts"), "new\n");
    assert.equal(read("edited.ts"), lines("A", "b", "c", "d", "E"), "both edits kept");
    assert.match(read("clash.ts"), /<<<<<<< yours\ntwo from me\n=======\nTWO from folio\n>>>>>>> folio 0.2.0/);
    assert.equal(existsSync(join(site, "gone.ts")), false, "unchanged file Folio removed is removed");
    assert.equal(read("gone-edited.ts"), "bye, edited\n", "changed file Folio removed stays");
    assert.equal(existsSync(join(site, "deleted-by-you.ts")), false, "a file you deleted stays deleted");
    assert.equal(read("added.ts"), "hello\n");
    assert.equal(read("both-added.ts"), "mine\n");
    assert.equal(read("both-added.ts.folio-new"), "folio's\n");
    assert.equal(read("README.md"), "My docs\n");
    assert.equal(read("README.md.folio-new"), "Folio, updated\n");
    assert.equal(read("content/docs/index.mdx"), "My own page\n", "content/ is untouched");
    assert.equal(existsSync(join(site, "content/docs/new-sample.mdx")), false);

    const pkg = JSON.parse(read("package.json"));
    assert.equal(pkg.name, "acme-docs");
    assert.deepEqual(pkg.folio, { version: "0.2.0" });
    assert.deepEqual(pkg.scripts, { dev: "next dev --turbo", lint: "eslint", build: "next build" });
    assert.deepEqual(pkg.dependencies, { added: "2.0.0", mine: "3.0.0", next: "16.5.0", react: "19.1.0" });

    assert.deepEqual(report.updated.sort(), [".gitignore", "package.json", "untouched.ts"]);
    assert.deepEqual(report.added, ["added.ts"]);
    assert.deepEqual(report.removed, ["gone.ts"]);
    assert.deepEqual(report.merged, ["edited.ts"]);
    assert.deepEqual(report.conflicts, ["clash.ts"]);
    assert.deepEqual(report.newCopies.sort(), ["README.md", "both-added.ts"]);
    assert.equal(report.kept.length, 2);
    assert.equal(report.skipped, 2);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test("a dry run writes nothing", () => {
  const work = mkdtempSync(join(tmpdir(), "folio-upgrade-test-"));
  try {
    const base = tree(join(work, "base"), { "a.ts": "old\n" });
    const next = tree(join(work, "next"), { "a.ts": "new\n", "b.ts": "added\n" });
    const site = tree(join(work, "site"), { "a.ts": "old\n" });
    const report = upgradeFiles({ baseDir: base, nextDir: next, siteDir: site, from: "1.0.0", to: "1.1.0", dryRun: true });
    assert.deepEqual(report.updated, ["a.ts"]);
    assert.deepEqual(report.added, ["b.ts"]);
    assert.equal(readFileSync(join(site, "a.ts"), "utf8"), "old\n");
    assert.equal(existsSync(join(site, "b.ts")), false);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test("mergePackageJson keeps your changes and notes clashes", () => {
  const { json, notes } = mergePackageJson(
    { overrides: { a: "1" }, engines: { node: ">=20" }, type: "module" },
    { overrides: { a: "1.5" }, engines: { node: ">=20" }, type: "module" },
    { overrides: { a: "2", b: { c: "3" } }, engines: { node: ">=22" } }
  );
  assert.deepEqual(json.overrides, { a: "1.5", b: { c: "3" } });
  assert.deepEqual(json.engines, { node: ">=22" });
  assert.equal("type" in json, false, "a field Folio dropped goes when you never changed it");
  assert.deepEqual(notes, ['overrides.a: kept "1.5"; Folio has "2"']);
});

test("pnpmOverrides flattens nested npm overrides", () => {
  assert.deepEqual(pnpmOverrides({ a: "1", b: { c: "2", ".": "3" } }), { a: "1", "b>c": "2", b: "3" });
});

test("pnpmSettings writes out vendored copies, from the workspace root when there is one", () => {
  const pkg = { devDependencies: { bail: "file:vendor/bail" }, overrides: { bail: "$bail", x: "npm:y@1" } };
  assert.deepEqual(pnpmSettings(pkg).slice(-2), ['  "bail": "file:vendor/bail"', '  "x": "npm:y@1"']);
  assert.deepEqual(pnpmSettings(pkg, "sites/docs").slice(-2), ['  "bail": "file:sites/docs/vendor/bail"', '  "x": "npm:y@1"']);
});

test("upgradeFiles moves files Folio moved, with the site's changes", () => {
  const work = mkdtempSync(join(tmpdir(), "folio-upgrade-test-"));
  try {
    const page = lines("export default function Page() {", "  return <main>Home</main>;", "}");
    const doc = lines("import a from 'a';", "export function DocPage() {", "  return 1;", "}", "// docs");
    const base = tree(join(work, "base"), {
      "app/page.tsx": page,
      "app/layout.tsx": lines("root", "layout"),
      "app/docs/doc-page.tsx": doc,
      "app/dashboard/page.tsx": "dash\n",
      "app/about/page.tsx": "about\n",
      "content/docs/a.mdx": "a\n",
    });
    const next = tree(join(work, "next"), {
      "app/(site)/page.tsx": page,
      "app/(site)/layout.tsx": lines("root", "layout", "with i18n"),
      "app/_docs/doc-page.tsx": doc.replace("return 1;", "return 2;"),
      "app/(site)/dashboard/page.tsx": "dash\n",
      "app/(site)/about/page.tsx": "about, new\n",
      "app/unrelated/page.tsx": "new\n",
      "content/docs/b/a.mdx": "a\n",
    });
    const site = tree(join(work, "site"), {
      "app/page.tsx": page.replace("Home", "Acme"),
      "app/layout.tsx": lines("root", "layout"),
      "app/docs/doc-page.tsx": doc.replace("// docs", "// my docs"),
      "app/about/page.tsx": "about, mine\n",
      "content/docs/a.mdx": "a\n",
    });

    assert.equal(findRenames(listTemplate(base), listTemplate(next)).get("app/docs/doc-page.tsx"), "app/_docs/doc-page.tsx");
    const report = upgradeFiles({ baseDir: base, nextDir: next, siteDir: site, from: "0.1.0", to: "0.2.0" });
    const at = (path) => (existsSync(join(site, path)) ? readFileSync(join(site, path), "utf8") : null);

    // Unchanged: moved and updated.
    assert.equal(at("app/layout.tsx"), null);
    assert.equal(at("app/(site)/layout.tsx"), lines("root", "layout", "with i18n"));
    // Changed by the site: moved with its changes.
    assert.equal(at("app/page.tsx"), null);
    assert.match(at("app/(site)/page.tsx"), /Acme/);
    // Moved and edited on both sides: merged.
    assert.equal(at("app/docs/doc-page.tsx"), null);
    assert.equal(at("app/_docs/doc-page.tsx"), doc.replace("return 1;", "return 2;").replace("// docs", "// my docs"));
    // Both changed the same line: conflict markers at the new path.
    assert.equal(at("app/about/page.tsx"), null);
    assert.match(at("app/(site)/about/page.tsx"), /<<<<<<< yours/);
    // Deleted by the site: stays deleted.
    assert.equal(at("app/(site)/dashboard/page.tsx"), null);
    // Folders the moves left empty are gone.
    assert.equal(existsSync(join(site, "app/docs")), false);
    // Not a move.
    assert.equal(at("app/unrelated/page.tsx"), "new\n");
    // content/ is the site's.
    assert.equal(at("content/docs/b/a.mdx"), null);
    assert.equal(at("content/docs/a.mdx"), "a\n");

    assert.deepEqual(report.moved.sort(), ["app/layout.tsx → app/(site)/layout.tsx", "app/page.tsx → app/(site)/page.tsx"]);
    assert.deepEqual(report.merged, ["app/docs/doc-page.tsx → app/_docs/doc-page.tsx"]);
    assert.deepEqual(report.conflicts, ["app/about/page.tsx → app/(site)/about/page.tsx"]);
    assert.ok(report.kept.some((line) => line.startsWith("app/(site)/dashboard/page.tsx")));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test("similarity compares lines", () => {
  assert.equal(similarity("a\nb\n", "a\nb\n"), 1);
  assert.equal(similarity("a\nb\n", "c\nd\n"), 0);
  assert.equal(similarity("a\nb\n", "a\nc\n"), 0.5);
});
