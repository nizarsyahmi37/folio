#!/usr/bin/env node
// Packs create-folio exactly as npm would publish it, scaffolds a site from
// the tarball into a temp dir, and checks the result. Pass --build to also
// install dependencies and run `next build` on the scaffolded site (slow).

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pkgDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const withBuild = process.argv.includes("--build");
const work = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "create-folio-"));

function sh(cmd, args, cwd) {
  return execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
}

function check(condition, message) {
  if (!condition) {
    console.error(`✗ ${message}`);
    process.exitCode = 1;
  } else {
    console.log(`✓ ${message}`);
  }
}

try {
  const packOutput = JSON.parse(
    sh("npm", ["pack", "--json", "--pack-destination", work], pkgDir)
  );
  // npm 11 prints an array, npm 12 an object keyed by package name.
  const [{ filename, files }] = Array.isArray(packOutput)
    ? packOutput
    : Object.values(packOutput);
  const packed = files.map((f) => f.path);
  check(packed.includes("template/_gitignore"), "tarball keeps the template's _gitignore");
  check(packed.includes("template/.env.example"), "tarball keeps .env.example");
  check(!packed.some((p) => /(^|\/)\.env(\.local)?$/.test(p)), "tarball has no real .env files");
  check(!packed.some((p) => p.includes("node_modules/") || p.includes(".next/")), "tarball has no build output");
  check(["lib/merge.mjs", "lib/upgrade.mjs", "lib/pnpm.mjs"].every((f) => packed.includes(f)), "tarball has the upgrade command");

  const tarball = join(work, filename);
  // Same entry point users get from `npm create folio`.
  sh("npx", ["--yes", "--package", tarball, "create-folio", "my-site", "--no-install", "--yes"], work);

  const site = join(work, "my-site");
  const pkg = JSON.parse(readFileSync(join(site, "package.json"), "utf8"));
  check(pkg.name === "my-site", "package.json name is set from the directory");
  check(pkg.folio?.version === JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8")).version, "package.json records the Folio version");
  check(existsSync(join(site, ".gitignore")), ".gitignore is restored");
  check(!existsSync(join(site, "_gitignore")), "_gitignore placeholder is removed");
  check(existsSync(join(site, "content/docs/index.mdx")), "starter content is present");
  check(!existsSync(join(site, "packages")), "monorepo packages are not copied");
  const pnpmYaml = existsSync(join(site, "pnpm-workspace.yaml"))
    ? readFileSync(join(site, "pnpm-workspace.yaml"), "utf8")
    : "";
  check(/allowBuilds:\n {2}"esbuild": true/.test(pnpmYaml), "pnpm-workspace.yaml allows esbuild's build script");
  check(
    Object.keys(pkg.overrides ?? {}).every((name) => pnpmYaml.includes(`"${name}`)),
    "pnpm-workspace.yaml repeats the npm overrides"
  );
  check(
    Object.entries(pkg.overrides ?? {}).every(([name, spec]) => {
      const own = spec.startsWith("$") ? (pkg.dependencies?.[spec.slice(1)] ?? pkg.devDependencies?.[spec.slice(1)]) : spec;
      return pkg.resolutions?.[name] === own;
    }),
    "resolutions repeat the npm overrides for Yarn"
  );

  // Answers given as flags.
  sh(
    "npx",
    ["--yes", "--package", tarball, "create-folio", "flagged", "--no-install", "--yes",
      "--name", "Acme Docs", "--url=https://docs.acme.dev", "--theme", "slate", "--languages", "en,fr", "--search", "algolia",
      "--algolia-app-id", "ABC123", "--algolia-index", "docs"],
    work
  );
  const flagged = join(work, "flagged");
  const config = readFileSync(join(flagged, "lib/site-config.ts"), "utf8");
  check(config.includes('name: "Acme Docs",') && config.includes('theme: "slate",'), "--name and --theme are written to lib/site-config.ts");
  check(config.includes('?? "https://docs.acme.dev",'), "--url is the default site URL");
  check(/languages: \["en", "fr"\]/.test(readFileSync(join(flagged, "lib/i18n.ts"), "utf8")), "--languages are written to lib/i18n.ts");
  check(/^NEXT_PUBLIC_ALGOLIA_APP_ID=ABC123$/m.test(readFileSync(join(flagged, ".env.local"), "utf8")), "Algolia settings go to .env.local");
  const defaults = readFileSync(join(site, "lib/site-config.ts"), "utf8");
  check(defaults.includes('name: "My site",') && !existsSync(join(site, ".env.local")), "--yes names the site after its directory and writes no .env.local");

  if (withBuild) {
    console.log("\nInstalling and building the scaffolded site…");
    execFileSync("npm", ["install", "--no-audit", "--no-fund"], { cwd: site, stdio: "inherit" });
    execFileSync("npm", ["run", "build"], { cwd: site, stdio: "inherit" });
    check(true, "scaffolded site builds");
  }
} finally {
  if (process.exitCode) console.error(`\nLeft files for inspection in ${work}`);
  else rmSync(work, { recursive: true, force: true });
}
