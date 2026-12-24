import fs from "fs";
import path from "path";
import {
  isMetaPath,
  isPagePath,
  type ContentSource,
  type SourceFile,
} from "./types";

// Paths below are built at runtime, which Turbopack can't scope statically,
// so it would trace the whole project into the server bundle. These calls
// carry `turbopackIgnore`; next.config.ts adds content/docs to the trace
// explicitly via `outputFileTracingIncludes`.

/** Reads docs from a folder on disk, e.g. `content/docs`. */
export class FileSystemSource implements ContentSource {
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
        else if (isMetaPath(rel)) files.push({ path: rel, type: "meta" });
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

  lastModified(file: string): Date | undefined {
    const full = this.locate(file);
    if (!fs.existsSync(/*turbopackIgnore: true*/ full)) return undefined;
    return fs.statSync(/*turbopackIgnore: true*/ full).mtime;
  }
}
