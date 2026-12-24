#!/usr/bin/env node
// Copies the Folio app at the repo root into ./template so it ships inside
// the create-folio package. Runs automatically on `npm pack` / `npm publish`
// (prepack). Only git-tracked files are copied, so local junk (.env.local,
// .next, node_modules, notes) never ends up in the published template.

import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pkgDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = resolve(pkgDir, "../..");
const out = join(pkgDir, "template");

/** Paths (relative to repo root) that belong to the monorepo, not the app. */
const EXCLUDE = [
  /^packages\//,
  /^\.github\//,
  /^package-lock\.json$/,
  /^pnpm-lock\.yaml$/,
  /^yarn\.lock$/,
  /^bun\.lockb?$/,
  /^IMPLEMENTATION_PLAN\.md$/,
];

/**
 * npm drops `.gitignore` from published tarballs (and may treat it as
 * .npmignore), so dotfiles are stored under a safe name and restored by the
 * CLI on scaffold.
 */
const RENAME = {
  ".gitignore": "_gitignore",
};

const tracked = execFileSync("git", ["ls-files", "-z"], {
  cwd: repoRoot,
  encoding: "utf8",
})
  .split("\0")
  .filter(Boolean)
  .filter((file) => !EXCLUDE.some((re) => re.test(file)))
  // A file can be tracked but deleted in the working tree.
  .filter((file) => existsSync(join(repoRoot, file)));

rmSync(out, { recursive: true, force: true });

for (const file of tracked) {
  const target = join(out, RENAME[file] ?? file);
  mkdirSync(dirname(target), { recursive: true });
  cpSync(join(repoRoot, file), target);
}

// Make the template's package.json a clean starting point for a new site.
const appPkgPath = join(out, "package.json");
const appPkg = JSON.parse(readFileSync(appPkgPath, "utf8"));
appPkg.name = "my-folio-docs"; // replaced with the project name by the CLI
appPkg.version = "0.1.0";
appPkg.private = true;
delete appPkg.workspaces;
writeFileSync(appPkgPath, JSON.stringify(appPkg, null, 2) + "\n");

// stderr, so `npm pack --json` output on stdout stays valid JSON.
console.error(`✓ create-folio template: ${tracked.length} files → ${out}`);
