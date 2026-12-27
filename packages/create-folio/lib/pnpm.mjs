import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

/** Dependencies whose install scripts pnpm should run (it blocks them by default). */
export const PNPM_ALLOW_BUILDS = ["esbuild"];

/**
 * npm's `overrides` in pnpm's form. pnpm ignores the package.json field, so
 * without this the patched versions Folio pins would quietly not apply:
 * `{ a: { b: "1" } }` becomes `{ "a>b": "1" }`.
 */
export function pnpmOverrides(overrides = {}, parent = "") {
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
export function pnpmSettings(pkg) {
  const lines = ["allowBuilds:", ...PNPM_ALLOW_BUILDS.map((name) => `  ${JSON.stringify(name)}: true`)];
  const overrides = Object.entries(pnpmOverrides(pkg.overrides));
  if (overrides.length) {
    lines.push("overrides:", ...overrides.map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`));
  }
  return lines;
}

/** The pnpm workspace `dir` would belong to, if any. */
export function findPnpmWorkspace(dir) {
  for (let current = dir; ; current = dirname(current)) {
    if (existsSync(join(current, "pnpm-workspace.yaml"))) return current;
    if (dirname(current) === current) return null;
  }
}

/** First line of the pnpm-workspace.yaml create-folio writes; `upgrade` rewrites only that file. */
export const PNPM_FILE_HEADER = "# Settings for pnpm. It ignores npm's \"overrides\" in package.json, so the";

/** The pnpm-workspace.yaml create-folio writes for a site outside a workspace. */
export function pnpmWorkspaceFile(pkg) {
  return [
    PNPM_FILE_HEADER,
    "# same overrides are here; keep the two in step. npm, Yarn and Bun skip this file.",
    ...pnpmSettings(pkg),
    "",
  ].join("\n");
}
