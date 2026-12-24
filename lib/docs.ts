import path from "path";
import { FileSystemSource } from "@/lib/source/fs";
import { createLoader, type Loader, type NavPage } from "@/lib/source/loader";

export type { DocFrontmatter } from "@/lib/source/schema";
export type {
  Breadcrumb,
  DocPage,
  NavFolder,
  NavItem,
  NavLink,
  NavPage,
  NavSeparator,
} from "@/lib/source/loader";
export type { DocHeading } from "@/lib/mdx/remark-headings";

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

export function getBreadcrumbs(slug: string[]) {
  return getDocs().getBreadcrumbs(slug);
}
