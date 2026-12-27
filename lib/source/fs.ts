import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";
import {
  isMetaPath, isTranslatedMetaPath,
  isPagePath,
  type ContentSource,
  type SourceFile,
} from "./types";

// Paths below are built at runtime, which Turbopack can't scope statically,
// so it would trace the whole project into the server bundle. These calls
// carry `turbopackIgnore`; next.config.ts adds content/docs to the trace
// explicitly via `outputFileTracingIncludes`.

/**
 * Last commit date of every file under `root`, from one `git log`. Empty
 * when `root` is not in a git checkout or git is missing.
 */
export function readGitDates(root: string): Map<string, Date> {
  const dates = new Map<string, Date>();
  let out: string;
  try {
    out = execFileSync(
      "git",
      ["-c", "core.quotePath=false", "log", "--format=%x00%cI", "--name-only", "--relative", "--", "."],
      { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 }
    );
  } catch {
    return dates;
  }
  return parseGitLog(out, dates);
}

/** Parses `git log --format=%x00%cI --name-only`; newest commit wins. */
export function parseGitLog(out: string, dates = new Map<string, Date>()): Map<string, Date> {
  let current: Date | undefined;
  for (const line of out.split("\n")) {
    if (line.startsWith("\0")) {
      const date = new Date(line.slice(1).trim());
      current = Number.isNaN(date.getTime()) ? undefined : date;
    } else if (line && current && !dates.has(line)) {
      dates.set(line, current);
    }
  }
  return dates;
}

/** Reads docs from a folder on disk, e.g. `content/docs`. */
export class FileSystemSource implements ContentSource {
  private gitDates?: Map<string, Date>;

  constructor(readonly root: string) {}

  list(): SourceFile[] {
    const files: SourceFile[] = [];
    const walk = (dir: string) => {
      if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) return;
      const entries = fs.readdirSync(/*turbopackIgnore: true*/ dir, {
        withFileTypes: true,
      });
      for (const entry of entries) {
        const full = path.join(/*turbopackIgnore: true*/ dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
          continue;
        }
        if (!entry.isFile()) continue;
        const rel = path.relative(this.root, full).split(path.sep).join("/");
        if (isPagePath(rel)) files.push({ path: rel, type: "page" });
        else if (isMetaPath(rel) || isTranslatedMetaPath(rel)) files.push({ path: rel, type: "meta" });
      }
    };
    walk(this.root);
    return files;
  }

  read(file: string): string | null {
    const full = this.locate(file);
    if (!fs.existsSync(/*turbopackIgnore: true*/ full)) return null;
    return fs.readFileSync(/*turbopackIgnore: true*/ full, "utf8");
  }

  locate(file: string): string {
    return path.join(/*turbopackIgnore: true*/ this.root, file);
  }

  /**
   * The file's last commit date, or its modification time when git has no
   * history for it. Shallow clones (Vercel, `actions/checkout` defaults)
   * only know the latest commit, so every page shows that date: fetch full
   * history for real dates.
   */
  lastModified(file: string): Date | undefined {
    this.gitDates ??= readGitDates(this.root);
    const committed = this.gitDates.get(file);
    if (committed) return committed;
    const full = this.locate(file);
    if (!fs.existsSync(/*turbopackIgnore: true*/ full)) return undefined;
    return fs.statSync(/*turbopackIgnore: true*/ full).mtime;
  }
}
