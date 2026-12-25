import fs from "node:fs";
import path from "node:path";

export const CONTENT_TYPES: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
};

/** Every file below `root` whose extension is in `extensions`, as path segments. */
export function listFiles(root: string, extensions: Set<string>): string[][] {
  const out: string[][] = [];
  const walk = (dir: string, prefix: string[]) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const segments = [...prefix, entry.name];
      if (entry.isDirectory()) walk(path.join(dir, entry.name), segments);
      else if (extensions.has(path.extname(entry.name).toLowerCase())) out.push(segments);
    }
  };
  walk(root, []);
  return out;
}

/**
 * Serves one file below `root`. Only listed extensions, and nothing outside
 * `root`, so a crafted path cannot read other files.
 */
export function serveFile(root: string, segments: string[], extensions: Set<string>): Response {
  const file = path.resolve(root, ...segments);
  const ext = path.extname(file).toLowerCase();
  if (!file.startsWith(root + path.sep) || !extensions.has(ext)) {
    return new Response("Not found", { status: 404 });
  }
  try {
    return new Response(fs.readFileSync(file), {
      headers: {
        "Content-Type": CONTENT_TYPES[ext] ?? "application/octet-stream",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
