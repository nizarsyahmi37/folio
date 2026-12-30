// `create-folio upgrade`: brings a Folio site up to this version of the
// template by a three-way merge (see merge.mjs). The site's starting version
// comes from `folio.version` in its package.json, from `--from`, or is
// detected by comparing the site with each published template.

import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { createInterface } from "node:readline/promises";
import { listTemplate, upgradeFiles } from "./merge.mjs";
import { findPnpmWorkspace, PNPM_FILE_HEADER, pnpmSettings, pnpmWorkspaceFile } from "./pnpm.mjs";

const HELP = (version) => `
create-folio upgrade (v${version})

Bring the Folio site in this folder up to Folio ${version}. Files you have
not changed are replaced, files you changed are merged with Folio's changes,
and content/ is left alone. Commit your work first, so you can review the
upgrade with git diff and undo it with git checkout.

Usage
  npx create-folio@latest upgrade [options]

Options
  --from <version>  The Folio version the site was made with (read from
                    package.json, or detected when it is not there)
  --dry-run         Show what would change without writing anything
  --force           Run even with uncommitted changes, or outside git
  -y, --yes         Accept the detected version without asking
  -h, --help        Show this help
`;

function fail(message) {
  console.error(`\n✗ ${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const opts = { from: undefined, dryRun: false, force: false, yes: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") opts.help = true;
    else if (arg === "--dry-run") opts.dryRun = true;
    else if (arg === "--force") opts.force = true;
    else if (arg === "-y" || arg === "--yes") opts.yes = true;
    else if (arg === "--from") opts.from = argv[++i];
    else if (arg.startsWith("--from=")) opts.from = arg.slice("--from=".length);
    else fail(`Unknown option: ${arg}`);
  }
  if (opts.from !== undefined && !/^\d+\.\d+\.\d+/.test(opts.from ?? "")) fail("--from needs a version, e.g. --from 0.5.4");
  return opts;
}

/** -1, 0 or 1, comparing `x.y.z` versions (pre-release tags are ignored). */
export function compareVersions(a, b) {
  const pa = a.split(/[.-]/).slice(0, 3).map(Number);
  const pb = b.split(/[.-]/).slice(0, 3).map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
  return 0;
}

function sh(cmd, args, cwd) {
  const result = spawnSync(cmd, args, {
    cwd,
    encoding: "utf8",
    shell: process.platform === "win32",
    stdio: ["ignore", "pipe", "pipe"],
  });
  return { ok: result.status === 0, out: (result.stdout ?? "").trim(), err: (result.stderr ?? "").trim() };
}

/** Published create-folio versions up to `max`, oldest first. */
function publishedVersions(max) {
  const result = sh("npm", ["view", "create-folio", "versions", "--json"]);
  if (!result.ok) fail(`Could not list create-folio versions from npm:\n${result.err}`);
  const versions = JSON.parse(result.out);
  return (Array.isArray(versions) ? versions : [versions])
    .filter((v) => /^\d+\.\d+\.\d+$/.test(v) && compareVersions(v, max) <= 0)
    .sort(compareVersions);
}

/** Downloads create-folio@version from npm and returns its template folder. */
function fetchTemplate(version, work) {
  const dir = join(work, version);
  rmSync(dir, { recursive: true, force: true });
  const packed = sh("npm", ["pack", `create-folio@${version}`, "--pack-destination", work, "--silent"]);
  if (!packed.ok) fail(`Could not download create-folio@${version}:\n${packed.err}`);
  const tarball = join(work, packed.out.split("\n").pop());
  const untar = spawnSync("tar", ["-xzf", tarball, "-C", work], { stdio: "pipe" });
  if (untar.status !== 0) fail(`Could not unpack ${tarball}.`);
  rmSync(tarball, { force: true });
  // npm tarballs unpack into package/.
  const unpacked = join(work, "package");
  renameSync(unpacked, dir);
  return join(dir, "template");
}

/** How many of a template's files (outside content/) the site has unchanged. */
function similarity(templateDir, siteDir) {
  let score = 0;
  for (const [path, file] of listTemplate(templateDir)) {
    if (path.startsWith("content/") || path === "package.json") continue;
    const own = join(siteDir, path);
    if (existsSync(own) && readFileSync(own).equals(readFileSync(file))) score += 1;
  }
  return score;
}

async function ask(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return /^y(es)?$/i.test((await rl.question(`${question} (yes) `)).trim() || "yes");
  } finally {
    rl.close();
  }
}

function list(title, items) {
  if (!items.length) return;
  console.log(`\n${title} (${items.length})`);
  for (const item of items) console.log(`  ${item}`);
}

export async function upgrade(argv, { version, templateDir }) {
  const opts = parseArgs(argv);
  if (opts.help) return console.log(HELP(version));

  const siteDir = process.cwd();
  const pkgPath = join(siteDir, "package.json");
  if (!existsSync(pkgPath)) fail("No package.json here. Run this in the folder of your Folio site.");
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
  const looksLikeFolio = existsSync(join(siteDir, "lib/site-config.ts")) && existsSync(join(siteDir, "content"));
  if (!pkg.folio && !looksLikeFolio) fail("This doesn't look like a Folio site (no lib/site-config.ts or content/).");

  // Changes must be reviewable and undoable.
  const status = sh("git", ["status", "--porcelain"], siteDir);
  if (!status.ok && !opts.force) {
    fail("This folder isn't a git repository. Commit the site to git first (so the upgrade can be reviewed and undone), or pass --force.");
  }
  if (status.ok && status.out && !opts.force && !opts.dryRun) {
    fail("You have uncommitted changes. Commit or stash them first, so the upgrade can be reviewed on its own, or pass --force.");
  }

  const work = mkdtempSync(join(tmpdir(), "folio-upgrade-"));
  try {
    let from = opts.from ?? pkg.folio?.version;
    let baseDir;
    if (from) {
      if (compareVersions(from, version) === 0) return console.log(`\n✓ Already on Folio ${version}.`);
      if (compareVersions(from, version) > 0) fail(`The site is on Folio ${from}, newer than this create-folio (${version}). Run npx create-folio@latest upgrade.`);
      console.log(`\nDownloading the Folio ${from} template…`);
      baseDir = fetchTemplate(from, work);
    } else {
      console.log("\nThe site doesn't record its Folio version. Comparing it with each release…");
      let best = null;
      for (const candidate of publishedVersions(version)) {
        const dir = fetchTemplate(candidate, work);
        const score = similarity(dir, siteDir);
        if (!best || score >= best.score) best = { version: candidate, score, dir };
      }
      if (!best) fail("No published Folio versions to compare with. Pass --from <version>.");
      from = best.version;
      baseDir = best.dir;
      if (compareVersions(from, version) === 0) {
        console.log(`\nThe site matches Folio ${version} best, so there is nothing to upgrade.`);
        console.log(`If it was made with an older version, pass it: --from <version>.`);
        if (!opts.dryRun && !pkg.folio) {
          pkg.folio = { version };
          writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");
          console.log(`Recorded "folio": { "version": "${version}" } in package.json.`);
        }
        return;
      }
      console.log(`The site matches Folio ${from} best (${best.score} files unchanged).`);
      const interactive = process.stdin.isTTY && process.stdout.isTTY;
      if (!opts.yes && !opts.dryRun && interactive && !(await ask(`Upgrade from ${from} to ${version}?`))) {
        return console.log("Nothing changed. Pass --from <version> to choose the version yourself.");
      }
    }

    console.log(`\n${opts.dryRun ? "Would upgrade" : "Upgrading"} Folio ${from} → ${version}`);
    const report = upgradeFiles({ baseDir, nextDir: templateDir, siteDir, from, to: version, dryRun: opts.dryRun });

    // Keep the pnpm settings create-folio wrote in step with the new overrides.
    const pnpmFile = join(siteDir, "pnpm-workspace.yaml");
    const merged = opts.dryRun ? null : JSON.parse(readFileSync(pkgPath, "utf8"));
    if (merged && existsSync(pnpmFile) && readFileSync(pnpmFile, "utf8").startsWith(PNPM_FILE_HEADER)) {
      const text = pnpmWorkspaceFile(merged);
      if (text !== readFileSync(pnpmFile, "utf8")) {
        writeFileSync(pnpmFile, text);
        report.updated.push("pnpm-workspace.yaml");
      }
    }

    list("Updated", report.updated);
    list("Added", report.added);
    list("Removed", report.removed);
    list("Moved by Folio, with your changes", report.moved);
    list("Merged with your changes", report.merged);
    list("Conflicts: both you and Folio changed the same lines (look for <<<<<<<)", report.conflicts);
    list("Folio's version saved next to yours as <file>.folio-new, to compare by hand", report.newCopies);
    list("Left as you have them", report.kept);
    list("package.json: kept your choice", report.packageNotes);
    if (report.skipped) console.log(`\ncontent/ is yours: ${report.skipped} sample files from the template were not touched.`);

    const workspace = findPnpmWorkspace(join(siteDir, ".."));
    if (workspace && merged) {
      console.log(
        `\nThis site is in a pnpm workspace: check that ${join(workspace, "pnpm-workspace.yaml")} has\n${pnpmSettings(merged, relative(workspace, siteDir))
          .map((line) => `    ${line}`)
          .join("\n")}`
      );
    }

    if (opts.dryRun) return console.log("\nDry run: nothing was written.");
    const changed =
      report.updated.length +
      report.added.length +
      report.removed.length +
      report.moved.length +
      report.merged.length +
      report.conflicts.length;
    console.log(`\n✓ Folio ${from} → ${version}: ${changed} files changed.`);
    console.log(`
Next:
  ${report.conflicts.length ? "Resolve the conflicts above, then r" : "R"}eview the changes: git diff
  Install the new dependencies: npm install (or your package manager)
  Check the site: npm run build
  Undo it (from a clean commit): git checkout -- . && git clean -fd`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
