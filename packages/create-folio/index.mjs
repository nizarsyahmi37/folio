#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const TEMPLATE_DIR = join(here, "template");
const { version } = JSON.parse(readFileSync(join(here, "package.json"), "utf8"));

/** Files stored under a safe name in the package, restored on scaffold. */
const RESTORE = { _gitignore: ".gitignore" };

const HELP = `
create-folio v${version}

Scaffold a Folio documentation site.

Usage
  npm create folio@latest [directory] [options]
  pnpm create folio [directory] [options]
  yarn create folio [directory] [options]
  bun create folio [directory] [options]

Options
  --install         Install dependencies after scaffolding
  --no-install      Skip installing dependencies (default in non-interactive shells)
  --git             Initialise a git repository with an initial commit
  -y, --yes         Accept defaults without prompting
  -h, --help        Show this help
  -v, --version     Show the version
`;

function parseArgs(argv) {
  const opts = { dir: undefined, install: undefined, git: false, yes: false };
  for (const arg of argv) {
    if (arg === "-h" || arg === "--help") opts.help = true;
    else if (arg === "-v" || arg === "--version") opts.version = true;
    else if (arg === "--install") opts.install = true;
    else if (arg === "--no-install") opts.install = false;
    else if (arg === "--git") opts.git = true;
    else if (arg === "-y" || arg === "--yes") opts.yes = true;
    else if (arg.startsWith("-")) fail(`Unknown option: ${arg}\n${HELP}`);
    else if (opts.dir === undefined) opts.dir = arg;
    else fail(`Unexpected argument: ${arg}`);
  }
  return opts;
}

function fail(message) {
  console.error(`\n✗ ${message}`);
  process.exit(1);
}

/** Which package manager invoked us (npm create / pnpm create / …). */
function detectPackageManager() {
  const agent = process.env.npm_config_user_agent ?? "";
  if (agent.startsWith("pnpm")) return "pnpm";
  if (agent.startsWith("yarn")) return "yarn";
  if (agent.startsWith("bun")) return "bun";
  return "npm";
}

/** Dependencies whose install scripts pnpm should run (it blocks them by default). */
const PNPM_ALLOW_BUILDS = ["esbuild"];

/**
 * npm's `overrides` in pnpm's form. pnpm ignores the package.json field, so
 * without this the patched versions Folio pins would quietly not apply:
 * `{ a: { b: "1" } }` becomes `{ "a>b": "1" }`.
 */
function pnpmOverrides(overrides = {}, parent = "") {
  const out = {};
  for (const [name, value] of Object.entries(overrides)) {
    if (name === ".") {
      if (parent) out[parent] = value;
      continue;
    }
    const key = parent ? `${parent}>${name}` : name;
    if (value && typeof value === "object") Object.assign(out, pnpmOverrides(value, key));
    else out[key] = value;
  }
  return out;
}

/** pnpm settings for the site, as YAML lines (JSON strings are valid YAML). */
function pnpmSettings(pkg) {
  const lines = ["allowBuilds:", ...PNPM_ALLOW_BUILDS.map((name) => `  ${JSON.stringify(name)}: true`)];
  const overrides = Object.entries(pnpmOverrides(pkg.overrides));
  if (overrides.length) {
    lines.push("overrides:", ...overrides.map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`));
  }
  return lines;
}

/** The pnpm workspace `dir` would belong to, if any. */
function findPnpmWorkspace(dir) {
  for (let current = dir; ; current = dirname(current)) {
    if (existsSync(join(current, "pnpm-workspace.yaml"))) return current;
    if (dirname(current) === current) return null;
  }
}

function toPackageName(dirName) {
  const name = dirName
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/^[._]+/, "")
    .replace(/[^a-z0-9-~._]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return name || "my-folio-docs";
}

function isEmptyDir(dir) {
  // Allow scaffolding into a directory that only holds VCS / OS metadata.
  const ignorable = new Set([".git", ".DS_Store", "Thumbs.db"]);
  return readdirSync(dir).every((entry) => ignorable.has(entry));
}

async function ask(question, fallback) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = (await rl.question(`${question} (${fallback}) `)).trim();
    return answer || fallback;
  } finally {
    rl.close();
  }
}

function run(cmd, args, cwd) {
  const result = spawnSync(cmd, args, {
    cwd,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  return result.status === 0;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) return console.log(HELP);
  if (opts.version) return console.log(version);

  if (!existsSync(TEMPLATE_DIR)) {
    fail(
      "Template not found. If you are running from the Folio repo, run `npm run build:template` first."
    );
  }

  const interactive = process.stdin.isTTY && process.stdout.isTTY && !opts.yes;
  const pm = detectPackageManager();

  let dirArg = opts.dir;
  if (!dirArg) {
    dirArg = interactive ? await ask("Project directory?", "my-docs") : "my-docs";
  }

  const targetDir = resolve(process.cwd(), dirArg);
  if (existsSync(targetDir) && !isEmptyDir(targetDir)) {
    fail(`Directory "${dirArg}" already exists and is not empty.`);
  }

  let install = opts.install;
  if (install === undefined) {
    install = interactive
      ? /^y(es)?$/i.test(await ask(`Install dependencies with ${pm}?`, "yes"))
      : false;
  }

  // 1. Copy the template.
  cpSync(TEMPLATE_DIR, targetDir, { recursive: true });
  for (const [from, to] of Object.entries(RESTORE)) {
    const src = join(targetDir, from);
    if (existsSync(src)) renameSync(src, join(targetDir, to));
  }

  // 2. Personalise package.json.
  const pkgPath = join(targetDir, "package.json");
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
  pkg.name = toPackageName(basename(targetDir));
  writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");

  const shownDir = relative(process.cwd(), targetDir) || ".";
  console.log(`\n✓ Created a Folio site in ${shownDir}`);

  // pnpm reads overrides and allowed build scripts from pnpm-workspace.yaml
  // at the workspace root. Inside an existing workspace that file is the
  // user's, so say what to add rather than writing to it.
  const settings = pnpmSettings(pkg);
  const workspace = findPnpmWorkspace(dirname(targetDir));
  if (workspace) {
    console.log(
      `\n! ${shownDir} is inside a pnpm workspace. Add these settings to ${join(
        relative(process.cwd(), workspace) || ".",
        "pnpm-workspace.yaml"
      )}\n  (merge them with any you already have), or pnpm install fails on esbuild's build\n  script and skips the patched dependency versions:\n\n${settings
        .map((line) => `    ${line}`)
        .join("\n")}`
    );
  } else {
    writeFileSync(
      join(targetDir, "pnpm-workspace.yaml"),
      [
        "# Settings for pnpm. It ignores npm's \"overrides\" in package.json, so the",
        "# same overrides are here; keep the two in step. npm, Yarn and Bun skip this file.",
        ...settings,
        "",
      ].join("\n")
    );
  }

  // 3. Optional install.
  if (install) {
    console.log(`\nInstalling dependencies with ${pm}…\n`);
    if (!run(pm, ["install"], targetDir)) {
      console.warn(`\n! ${pm} install failed — run it manually inside ${shownDir}.`);
      install = false;
    }
  }

  // 4. Optional git init.
  if (opts.git) {
    const ok =
      run("git", ["init", "--quiet"], targetDir) &&
      run("git", ["add", "-A"], targetDir) &&
      run("git", ["commit", "--quiet", "-m", "Initial commit from create-folio"], targetDir);
    if (!ok) console.warn("\n! Could not create the initial git commit.");
  }

  const runCmd = pm === "npm" ? "npm run" : pm;
  const steps = [
    shownDir !== "." ? `cd ${shownDir}` : null,
    install ? null : `${pm} install`,
    `${runCmd} dev`,
  ].filter(Boolean);

  console.log(`
Next steps:
${steps.map((s) => `  ${s}`).join("\n")}

Then open http://localhost:3000/docs and start writing in content/docs/.
Branding lives in lib/site-config.ts.
`);
}

main().catch((error) => fail(error?.message ?? String(error)));
