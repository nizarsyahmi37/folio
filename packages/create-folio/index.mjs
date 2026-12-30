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
import { parseLanguages, personalize, SEARCH, THEMES, titleFromDir, validateOptions } from "./lib/personalize.mjs";
import { findPnpmWorkspace, pnpmSettings, pnpmWorkspaceFile } from "./lib/pnpm.mjs";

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

  npx create-folio@latest upgrade [options]
      Bring an existing Folio site up to this version (see upgrade --help)

Options
  --name <name>     Site name (default: from the directory)
  --url <url>       Where the site will be served, e.g. https://docs.example.com
  --theme <theme>   Color preset: ${THEMES.join(", ")} (default: paper)
  --languages <l>   Languages, default first, e.g. en,fr,de (default: en)
  --search <s>      Search: builtin (in the browser) or algolia (default: builtin)
  --algolia-app-id <id>, --algolia-search-key <key>, --algolia-index <name>
                    Algolia settings, written to .env.local
  --adsense <id>    AdSense publisher id (ca-pub-…), written to .env.local
  --install         Install dependencies after scaffolding
  --no-install      Skip installing dependencies (default in non-interactive shells)
  --git             Initialise a git repository with an initial commit
  -y, --yes         Accept defaults without prompting
  -h, --help        Show this help
  -v, --version     Show the version
`;

/** Options that take a value: `--name Docs` or `--name=Docs`. */
const VALUE_OPTIONS = {
  "--name": "name",
  "--url": "url",
  "--theme": "theme",
  "--languages": "languages",
  "--search": "search",
  "--algolia-app-id": "algoliaAppId",
  "--algolia-search-key": "algoliaSearchKey",
  "--algolia-index": "algoliaIndex",
  "--adsense": "adsense",
};

function parseArgs(argv) {
  const opts = { dir: undefined, install: undefined, git: false, yes: false };
  for (let i = 0; i < argv.length; i++) {
    let arg = argv[i];
    const eq = arg.indexOf("=");
    const flag = arg.startsWith("--") && eq !== -1 ? arg.slice(0, eq) : arg;
    if (VALUE_OPTIONS[flag]) {
      const value = flag !== arg ? arg.slice(eq + 1) : argv[++i];
      if (value === undefined) fail(`${flag} needs a value`);
      opts[VALUE_OPTIONS[flag]] = value;
      continue;
    }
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

async function ask(question, fallback, shown = fallback) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = (await rl.question(`${question} (${shown}) `)).trim();
    return answer || fallback;
  } finally {
    rl.close();
  }
}

/** Asks until `check` accepts the answer (it throws to say why not). */
async function askValid(question, fallback, check, shown) {
  for (;;) {
    const answer = await ask(question, fallback, shown);
    try {
      check(answer);
      return answer;
    } catch (error) {
      console.log(`  ${error.message}`);
    }
  }
}

/** The site's name, URL, theme, languages, search and ads: from flags, else asked, else defaults. */
async function siteOptions(opts, interactive, dirName) {
  const pick = async (key, question, fallback, check, shown) => {
    if (opts[key] !== undefined) return opts[key];
    return interactive ? askValid(question, fallback, check, shown) : fallback;
  };
  const name = await pick("name", "Site name?", titleFromDir(dirName), () => {});
  const url = await pick("url", "Site URL?", "http://localhost:3000", (url) => validateOptions({ url }));
  const theme = await pick("theme", `Color theme (${THEMES.join(", ")})?`, "paper", (theme) => validateOptions({ theme }));
  const languages = parseLanguages(await pick("languages", "Languages, default first (e.g. en,fr)?", "en", parseLanguages));
  const search = await pick("search", `Search (${SEARCH.join(", ")})?`, "builtin", (search) => validateOptions({ search }));
  const algolia = {};
  if (search === "algolia") {
    const optional = (key, question, check) => pick(key, question, "", check, "set it later in .env.local");
    algolia.appId = await optional("algoliaAppId", "Algolia application id?", (appId) => validateOptions({ algolia: { appId } }));
    algolia.searchKey = await optional("algoliaSearchKey", "Algolia search-only API key?", () => {});
    algolia.indexName = await optional("algoliaIndex", "Algolia index name?", (indexName) => validateOptions({ algolia: { indexName } }));
  }
  const adsense = await pick("adsense", "AdSense publisher id?", "", (adsense) => validateOptions({ adsense }), "none");
  const options = { name, url, theme, languages, search, algolia, adsense: adsense || undefined };
  validateOptions(options);
  return options;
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
  if (process.argv[2] === "upgrade") {
    const { upgrade } = await import("./lib/upgrade.mjs");
    return upgrade(process.argv.slice(3), { version, templateDir: TEMPLATE_DIR });
  }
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

  let site;
  try {
    site = await siteOptions(opts, interactive, basename(targetDir));
  } catch (error) {
    fail(error.message);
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
  // Which Folio the site started from, so `create-folio upgrade` knows what changed.
  pkg.folio = { ...pkg.folio, version };
  writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");

  // 3. The site's name, URL, theme, languages, search and ads.
  const warnings = personalize(targetDir, site);

  const shownDir = relative(process.cwd(), targetDir) || ".";
  console.log(`\n✓ Created a Folio site in ${shownDir}`);
  for (const warning of warnings) console.warn(`! ${warning}`);

  // pnpm reads overrides and allowed build scripts from pnpm-workspace.yaml
  // at the workspace root. Inside an existing workspace that file is the
  // user's, so say what to add rather than writing to it.
  const workspace = findPnpmWorkspace(dirname(targetDir));
  const settings = pnpmSettings(pkg, workspace ? relative(workspace, targetDir) : "");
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
    writeFileSync(join(targetDir, "pnpm-workspace.yaml"), pnpmWorkspaceFile(pkg));
  }

  // 4. Optional install.
  if (install) {
    console.log(`\nInstalling dependencies with ${pm}…\n`);
    if (!run(pm, ["install"], targetDir)) {
      console.warn(`\n! ${pm} install failed — run it manually inside ${shownDir}.`);
      install = false;
    }
  }

  // 5. Optional git init.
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
Branding lives in lib/site-config.ts${site.search === "algolia" || site.adsense ? "; keys in .env.local" : ""}.
`);
}

main().catch((error) => fail(error?.message ?? String(error)));
