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

/** A path without route groups: `app/(site)/page.tsx` → `app/page.tsx`. */
function withoutGroups(path) {
  return path.replace(/\/\([^/]+\)(?=\/)/g, "");
}

/** How alike two texts are, 0 to 1, by the lines they share. */
export function similarity(a, b) {
  const count = (text) => {
    const lines = new Map();
    for (const line of text.toString().split("\n")) {
      const key = line.trim();
      if (key) lines.set(key, (lines.get(key) ?? 0) + 1);
    }
    return lines;
  };
  const [x, y] = [count(a), count(b)];
  let shared = 0;
  let total = 0;
  for (const [line, n] of x) shared += Math.min(n, y.get(line) ?? 0);
  for (const n of [...x.values(), ...y.values()]) total += n;
  return total ? (2 * shared) / total : 1;
}

/**
 * Files Folio moved between versions: `old → new` for each path that left
 * the template while another arrived that is the same file. A move into a
 * route group (`app/page.tsx` → `app/(site)/page.tsx`) always counts; other
 * moves need the same file name and mostly the same lines, or the same
 * contents.
 */
export function findRenames(base, next) {
  const gone = [...base.keys()].filter((path) => !next.has(path));
  const arrived = new Set([...next.keys()].filter((path) => !base.has(path)));
  const renames = new Map();
  for (const from of gone) {
    const before = read(base.get(from));
    let best;
    let bestScore = 0;
    for (const to of arrived) {
      const after = read(next.get(to));
      let score = 0;
      if (withoutGroups(to) === withoutGroups(from)) score = 2;
      else if (same(before, after)) score = 1.5;
      else if (to.split("/").pop() === from.split("/").pop() && !isBinary(before) && !isBinary(after)) {
        const s = similarity(before, after);
        if (s >= 0.5) score = s;
      }
      if (score > bestScore) [best, bestScore] = [to, score];
    }
    if (best) {
      renames.set(from, best);
      arrived.delete(best);
    }
  }
  return renames;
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
    moved: [],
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
    if (dryRun) return;
    rmSync(join(siteDir, path));
    // Folders left empty go too (a moved route leaves its old folder behind).
    for (let dir = dirname(path); dir !== "."; dir = dirname(dir)) {
      const full = join(siteDir, dir);
      if (!existsSync(full) || readdirSync(full).length) break;
      rmSync(full, { recursive: true });
    }
  };
  // A file the site has its own version of: put Folio's next to it.
  const offer = (path, data) => {
    write(`${path}.folio-new`, data);
    report.newCopies.push(path);
  };

  // Files Folio moved: the site's version (with its changes) moves too, so
  // the old path does not linger next to the new one (two routes for one URL).
  const handled = new Set();
  for (const [from, to] of findRenames(base, next)) {
    if (SKIP.some((re) => re.test(from) || re.test(to))) continue;
    const y = read(join(siteDir, from));
    if (read(join(siteDir, to)) !== null) continue; // Already there: merged as usual.
    handled.add(from).add(to);
    if (y === null) {
      report.kept.push(`${to} (you deleted ${from}, so it stays deleted)`);
      continue;
    }
    const b = read(base.get(from));
    const n = read(next.get(to));
    const label = `${from} → ${to}`;
    if (same(y, b) || same(y, n)) {
      write(to, n);
      report.moved.push(label);
    } else if (same(b, n)) {
      write(to, y); // Only moved: yours as it is.
      report.moved.push(label);
    } else if (isBinary(y) || isBinary(b) || isBinary(n)) {
      write(to, y);
      offer(to, n);
      report.moved.push(label);
    } else {
      const result = merge(y, b, n, ["yours", `folio ${from}`, `folio ${to}`]);
      if (!result) {
        write(to, y);
        offer(to, n);
        report.moved.push(label);
      } else {
        write(to, result.text);
        (result.conflicts ? report.conflicts : report.merged).push(label);
      }
    }
    remove(from);
  }

  const paths = [...new Set([...base.keys(), ...next.keys()])].sort();
  for (const path of paths) {
    if (handled.has(path)) continue;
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
