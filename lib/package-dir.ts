import fs from "node:fs";
import path from "node:path";

/**
 * The folder of an installed package, found the way Node looks for it: in
 * `node_modules` of the project, then of each folder above it. Workspaces
 * (npm, Yarn, pnpm with a hoisted layout) often install packages at the
 * workspace root rather than next to the site.
 */
export function packageDir(name: string, from = process.cwd()): string {
  for (let dir = from; ; dir = path.dirname(dir)) {
    const candidate = path.join(/*turbopackIgnore: true*/ dir, "node_modules", name);
    if (fs.existsSync(/*turbopackIgnore: true*/ path.join(candidate, "package.json"))) return candidate;
    if (path.dirname(dir) === dir) break;
  }
  throw new Error(`Cannot find the package "${name}". Is it installed?`);
}
