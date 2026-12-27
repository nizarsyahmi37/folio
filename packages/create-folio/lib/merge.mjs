// The file-by-file part of `create-folio upgrade`: a three-way merge of the
// template the site was made from (base), the site as it is now (yours) and
// the new template (next). Pure apart from reading and writing files, so it
// can be tested on folders.

import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";

/** Files stored under a safe name in the package, restored on scaffold. */
export const RESTORE = { _gitignore: ".gitignore" };

/**
 * Left alone: the site's own writing. The template's sample pages change
 * between versions, and those changes are not the site's to take.
 */
const SKIP = [/^content\//];

/** Kept as they are once changed: rarely worth merging line by line. */
const KEEP_IF_CHANGED = new Set(["README.md"]);

/** Every file under `dir`, as `/`-separated paths, with template names restored. */
export function listTemplate(dir) {
  const files = new Map();
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) {
        const path = relative(dir, full).split(sep).join("/");
        const name = path.split("/").pop();
        const restored = path.includes("/") ? path : (RESTORE[name] ?? path);
        files.set(restored, full);
      }
    }
  };
  walk(dir);
  return files;
}

function read(file) {
  return file && existsSync(file) ? readFileSync(file) : null;
}

function isBinary(buffer) {
  return buffer.subarray(0, 8000).includes(0);
}

function same(a, b) {
  return a !== null && b !== null && a.equals(b);
}

/**
 * Merges text with `git merge-file`, leaving conflict markers where both
 * sides changed the same lines. `null` when git is not available.
 */
export function mergeText(yours, base, next, labels) {
  const dir = mkdtempSync(join(tmpdir(), "folio-merge-"));
  try {
    const files = ["yours", "base", "next"].map((name, i) => {
      const file = join(dir, name);
      writeFileSync(file, [yours, base, next][i]);
      return file;
    });
    const result = spawnSync(
      "git",
      ["merge-file", "-p", "-L", labels[0], "-L", labels[1], "-L", labels[2], ...files],
      { encoding: "buffer" }
    );
    // Exit status: 0 clean, the number of conflicts, or negative on error.
    if (result.error || result.status === null || result.status > 127) return null;
    return { text: result.stdout, conflicts: result.status };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const USER_OWNED = new Set(["name", "version", "private", "description", "folio"]);

function json(value) {
  return JSON.stringify(value);
}

/**
 * Three-way merge of package.json, key by key: a dependency, script or
 * override the site never touched follows the template, one the site
 * changed stays, and both changing the same key keeps the site's and says so.
 */
export function mergePackageJson(base, yours, next) {
  const out = structuredClone(yours);
  const notes = [];
  const keys = new Set([...Object.keys(base), ...Object.keys(next)]);
  for (const key of keys) {
    if (USER_OWNED.has(key)) continue;
    const [b, y, n] = [base[key], yours[key], next[key]];
    const objects = [b, y, n].every((v) => v === undefined || (v && typeof v === "object" && !Array.isArray(v)));
    if (!objects) {
      if (json(b) === json(n) || json(y) === json(n)) continue;
      if (json(y) === json(b)) {
        if (n === undefined) delete out[key];
        else out[key] = n;
      } else notes.push(`"${key}": kept yours; Folio changed it to ${json(n)}`);
      continue;
    }
    const merged = { ...(y ?? {}) };
    for (const name of new Set([...Object.keys(b ?? {}), ...Object.keys(n ?? {})])) {
      const [bv, yv, nv] = [b?.[name], y?.[name], n?.[name]];
      if (json(bv) === json(nv) || json(yv) === json(nv)) continue;
      if (json(yv) === json(bv)) {
        if (nv === undefined) delete merged[name];
        else merged[name] = nv;
      } else {
        notes.push(
          nv === undefined
            ? `${key}.${name}: kept yours; Folio removed it`
            : `${key}.${name}: kept ${json(yv ?? null)}; Folio has ${json(nv)}`
        );
      }
    }
    // Dependency lists are sorted by npm; keep them that way.
    const sorted = /dependencies$/i.test(key)
      ? Object.fromEntries(Object.entries(merged).sort(([a], [z]) => a.localeCompare(z)))
      : merged;
    if (Object.keys(sorted).length || y !== undefined) out[key] = sorted;
  }
  return { json: out, notes };
}

/**
 * Works out, and unless `dryRun` applies, what the upgrade does to each
 * file. Returns lists of paths by outcome.
 */
export function upgradeFiles({ baseDir, nextDir, siteDir, from, to, dryRun = false, merge = mergeText }) {
  const base = listTemplate(baseDir);
  const next = listTemplate(nextDir);
  const report = {
    updated: [],
    added: [],
    removed: [],
    merged: [],
    conflicts: [],
    kept: [],
    newCopies: [],
    skipped: 0,
    packageNotes: [],
  };
  const write = (path, data) => {
    if (dryRun) return;
    const file = join(siteDir, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, data);
  };
  const remove = (path) => {
    if (!dryRun) rmSync(join(siteDir, path));
  };
  // A file the site has its own version of: put Folio's next to it.
  const offer = (path, data) => {
    write(`${path}.folio-new`, data);
    report.newCopies.push(path);
  };

  const paths = [...new Set([...base.keys(), ...next.keys()])].sort();
  for (const path of paths) {
    if (SKIP.some((re) => re.test(path))) {
      report.skipped += 1;
      continue;
    }
    const b = read(base.get(path));
    const n = read(next.get(path));
    const y = read(join(siteDir, path));

    if (path === "package.json") {
      if (!y || !n) continue;
      const result = mergePackageJson(JSON.parse(b ?? "{}"), JSON.parse(y), JSON.parse(n));
      result.json.folio = { ...result.json.folio, version: to };
      const text = JSON.stringify(result.json, null, 2) + "\n";
      if (text !== y.toString()) {
        write(path, text);
        report.updated.push(path);
      }
      report.packageNotes = result.notes;
      continue;
    }

    if (same(b, n)) continue; // Folio did not change it.
    if (n === null) {
      // Removed from Folio.
      if (y === null) continue;
      if (b === null || same(y, b)) {
        remove(path);
        report.removed.push(path);
      } else report.kept.push(`${path} (Folio removed it; yours is changed, so it stays)`);
      continue;
    }
    if (y === null) {
      if (b === null) {
        write(path, n);
        report.added.push(path);
      } else report.kept.push(`${path} (you deleted it, so it stays deleted)`);
      continue;
    }
    if (same(y, n)) continue; // Already up to date.
    if (b !== null && same(y, b)) {
      write(path, n);
      report.updated.push(path);
      continue;
    }
    // Both sides changed it, or both added it.
    if (KEEP_IF_CHANGED.has(path) || b === null || isBinary(y) || isBinary(n) || isBinary(b)) {
      offer(path, n);
      continue;
    }
    const result = merge(y, b, n, ["yours", `folio ${from}`, `folio ${to}`]);
    if (!result) {
      offer(path, n);
    } else {
      write(path, result.text);
      (result.conflicts ? report.conflicts : report.merged).push(path);
    }
  }
  return report;
}
