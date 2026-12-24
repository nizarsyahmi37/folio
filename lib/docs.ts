import path from "path";
import { FileSystemSource } from "@/lib/source/fs";
import { createLoader, type Loader, type NavPage } from "@/lib/source/loader";

export type { DocFrontmatter } from "@/lib/source/schema";
export type {
  DocPage,
  NavFolder,
  NavItem,
  NavPage,
} from "@/lib/source/loader";

const source = new FileSystemSource(path.join(process.cwd(), "content/docs"));

// Production builds read the content once. In development the loader is
// rebuilt on every call so edits to MDX and meta.json show up on refresh.
let cached: Loader | undefined;

export function getDocs(): Loader {
  if (process.env.NODE_ENV !== "production") return createLoader(source);
  return (cached ??= createLoader(source));
}

export function getDocsNavTree() {
  return getDocs().tree;
}

export function getFlattenedNav(): NavPage[] {
  return getDocs().flat;
}

export function getAllDocSlugs(): { slug: string[] }[] {
  return getDocs().pages.map((page) => ({ slug: page.slug }));
}

export function getDocBySlug(slug: string[]) {
  return getDocs().getPage(slug);
}

export function getAdjacentDocs(slug: string[]) {
  return getDocs().getAdjacent(slug);
}

function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-");
}

export type DocHeading = {
  id: string;
  text: string;
  level: 2 | 3;
};

export function extractHeadings(content: string): DocHeading[] {
  const headings: DocHeading[] = [];
  const slugger = new Map<string, number>();

  const lines = content.split("\n");
  for (const line of lines) {
    const match = /^(#{2,3})\s+(.+)$/.exec(line.trim());
    if (!match) continue;

    const level = match[1].length as 2 | 3;
    const text = match[2].replace(/#+$/, "").trim();
    let id = slugifyHeading(text);
    const count = slugger.get(id) ?? 0;
    if (count > 0) {
      id = `${id}-${count}`;
    }
    slugger.set(slugifyHeading(text), count + 1);

    headings.push({ id, text, level });
  }

  return headings;
}
