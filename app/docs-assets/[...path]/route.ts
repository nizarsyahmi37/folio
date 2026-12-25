import { CONTENT_DIR, IMAGE_EXTENSIONS } from "@/lib/mdx/remark-image";
import { listFiles, serveFile } from "@/lib/static-files";

// Images kept next to the MDX files in content/docs (`![](./diagram.png)`).
export function generateStaticParams() {
  const files = listFiles(CONTENT_DIR, IMAGE_EXTENSIONS).map((segments) => ({ path: segments }));
  // The build needs at least one path; this one answers 404.
  return files.length ? files : [{ path: ["none"] }];
}

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await params;
  return serveFile(CONTENT_DIR, segments, IMAGE_EXTENSIONS);
}
