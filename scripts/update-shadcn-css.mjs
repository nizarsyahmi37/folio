#!/usr/bin/env node
// Updates app/shadcn.css from shadcn's published package.
//
//   npm run update:shadcn-css            latest version
//   npm run update:shadcn-css -- 4.25.0  a given version
//
// The site only needs shadcn's dist/tailwind.css, so it is copied into the
// repo instead of installing the shadcn CLI and its dependencies. This script
// downloads the package tarball (no dependencies, no install scripts), copies
// the file out and records the version in the header.

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(import.meta.url), "../..");
const target = join(root, "app/shadcn.css");
const version = process.argv[2] ?? "latest";

const header = (v) => `/*
 * Tailwind variants, utilities and keyframes for shadcn/ui components.
 * Copied from shadcn@${v} (dist/tailwind.css, MIT License,
 * https://github.com/shadcn-ui/ui), so the shadcn CLI and its dependencies
 * are not installed with the site. Use the CLI with \`npx shadcn add\`.
 * Update with \`npm run update:shadcn-css\`.
 */

`;

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const dir = mkdtempSync(join(tmpdir(), "shadcn-css-"));

try {
  const [packed] = JSON.parse(
    execFileSync(npm, ["pack", `shadcn@${version}`, "--json", "--pack-destination", dir], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
      shell: process.platform === "win32",
    }),
  );
  execFileSync("tar", ["-xzf", join(dir, packed.filename), "-C", dir, "package/dist/tailwind.css"]);
  const css = readFileSync(join(dir, "package/dist/tailwind.css"), "utf8");
  const next = header(packed.version) + css;
  const current = existsSync(target) ? readFileSync(target, "utf8") : "";

  if (current === next) {
    console.log(`app/shadcn.css is up to date (shadcn@${packed.version}).`);
  } else {
    writeFileSync(target, next);
    console.log(`Updated app/shadcn.css to shadcn@${packed.version}.`);
  }
  // For CI: lets the workflow name the version in its pull request.
  if (process.env.GITHUB_OUTPUT) {
    writeFileSync(process.env.GITHUB_OUTPUT, `version=${packed.version}\n`, { flag: "a" });
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
