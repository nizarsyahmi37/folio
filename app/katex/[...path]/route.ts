import path from "node:path";
import { packageDir } from "@/lib/package-dir";
import { listFiles, serveFile } from "@/lib/static-files";

// KaTeX's stylesheet and fonts, served from the installed package so math
// pages need no CDN. Only pages with math link the stylesheet.
const ROOT = path.join(packageDir("katex"), "dist");
const EXTENSIONS = new Set([".css", ".woff2", ".woff", ".ttf"]);

export function generateStaticParams() {
  return listFiles(ROOT, EXTENSIONS)
    .filter((segments) => segments[0] === "fonts" || segments.join("/") === "katex.min.css")
    .map((segments) => ({ path: segments }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await params;
  return serveFile(ROOT, segments, EXTENSIONS);
}
