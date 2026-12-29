import path from "node:path";
import { contentConfig } from "@/lib/content-config";
import { SNAPSHOT_DIR } from "./snapshot";

const listeners = new Set<() => void>();
let current: string | undefined;

/**
 * The folder the docs are read from: content/docs, the snapshot of another
 * source, or a newer snapshot a running server pulled (lib/source/refresh.ts).
 */
export function contentDir(): string {
  if (current) return current;
  return contentConfig.source.type === "fs"
    ? path.join(/*turbopackIgnore: true*/ process.cwd(), "content/docs")
    : SNAPSHOT_DIR;
}

/** Switches to another snapshot folder; cached loaders are dropped. */
export function setContentDir(dir: string): void {
  if (dir === current) return;
  current = dir;
  for (const listener of listeners) listener();
}

/** Called after `setContentDir`, to clear what was built from the old folder. */
export function onContentDirChange(listener: () => void): void {
  listeners.add(listener);
}
