import { IMAGE_EXTENSIONS } from "@/lib/mdx/remark-image";
import { contentDir } from "@/lib/source/root";
import { listFiles, serveFile } from "@/lib/static-files";

// Images kept next to the MDX files in content/docs, or in the snapshot of
// another content source (`![](./diagram.png)`).
export function generateStaticParams() {
  const files = listFiles(contentDir(), IMAGE_EXTENSIONS).map((segments) => ({ path: segments }));
  // The build needs at least one path; this one answers 404.
  return files.length ? files : [{ path: ["none"] }];
}

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await params;
  return serveFile(contentDir(), segments, IMAGE_EXTENSIONS);
}
