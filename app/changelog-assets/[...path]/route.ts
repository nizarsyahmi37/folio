import { ASSET_ROOTS, IMAGE_EXTENSIONS } from "@/lib/mdx/remark-image";
import { listFiles, serveFile } from "@/lib/static-files";

// Images kept next to the MDX files in content/changelog.
const ROOT = ASSET_ROOTS[2].dir;

export function generateStaticParams() {
  const files = listFiles(ROOT, IMAGE_EXTENSIONS).map((segments) => ({ path: segments }));
  // The build needs at least one path; this one answers 404.
  return files.length ? files : [{ path: ["none"] }];
}

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await params;
  return serveFile(ROOT, segments, IMAGE_EXTENSIONS);
}
