import {
  isMetaPath,
  isTranslatedMetaPath,
  isPagePath,
  type ContentSource,
  type SourceFile,
} from "./types";

/** A source backed by an object of `path → contents`, for tests. */
export function memorySource(files: Record<string, string>): ContentSource {
  return {
    list: () =>
      Object.keys(files).flatMap((path): SourceFile[] => {
        if (isPagePath(path)) return [{ path, type: "page" }];
        if (isMetaPath(path) || isTranslatedMetaPath(path)) return [{ path, type: "meta" }];
        return [];
      }),
    read: (path) => files[path] ?? null,
    locate: (path) => `memory:${path}`,
  };
}
