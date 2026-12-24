import matter from "gray-matter";
import type { ContentSource } from "./types";

export type DocFrontmatter = {
  title?: string;
  description?: string;
  /** BCP 47 language tag for this page (WCAG 3.1.1). */
  lang?: string;
  /** Set `ads: false` to hide doc ad placements on this page. */
  ads?: boolean;
};

type MetaEntry =
  | string
  | {
      title?: string;
      order?: number;
      hidden?: boolean;
    };

type FolderMeta = { entries: Record<string, MetaEntry> };

/** Reads a meta.json file; invalid JSON is treated as empty. */
function parseMeta(raw: string): FolderMeta {
  try {
    return { entries: JSON.parse(raw) as Record<string, MetaEntry> };
  } catch {
    return { entries: {} };
  }
}

export type DocPage = {
  slug: string[];
  href: string;
  /** Path inside the source, e.g. `guides/setup.mdx`. */
  path: string;
  /** Where the file lives (absolute path for the file system source). */
  filePath: string;
  frontmatter: DocFrontmatter & { title: string };
  content: string;
  lastModified?: Date;
};

export type NavPage = {
  type: "page";
  name: string;
  title: string;
  href: string;
  slug: string[];
  order: number;
  hidden: boolean;
};

export type NavFolder = {
  type: "folder";
  name: string;
  title: string;
  href?: string;
  slug?: string[];
  order: number;
  hidden: boolean;
  children: NavItem[];
};

export type NavItem = NavPage | NavFolder;

export type Loader = {
  /** Sidebar tree. */
  tree: NavItem[];
  /** Every page, including ones hidden from the sidebar. */
  pages: DocPage[];
  getPage(slug: string[]): DocPage | null;
  /** Pages in reading order, for previous / next links. */
  flat: NavPage[];
  getAdjacent(slug: string[]): { prev: NavPage | null; next: NavPage | null };
};

type Dir = {
  path: string;
  slug: string[];
  pages: Map<string, string>;
  dirs: Map<string, Dir>;
  index?: string;
  meta: FolderMeta;
};

const DEFAULT_ORDER = 999;

export function humanizeName(name: string): string {
  return name.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function slugToHref(slug: string[]): string {
  return slug.length === 0 ? "/docs" : `/docs/${slug.join("/")}`;
}

/** `guides/setup.mdx` → `["guides", "setup"]`; `guides/index.mdx` → `["guides"]`. */
export function pathToSlug(file: string): string[] {
  const parts = file.replace(/\.(mdx|md)$/i, "").split("/").filter(Boolean);
  if (parts[parts.length - 1] === "index") parts.pop();
  return parts;
}

/** Which file wins when two map to one slug: x.mdx, x.md, x/index.mdx, x/index.md. */
function pathRank(file: string): number {
  const isIndex = /(^|\/)index\.(mdx|md)$/i.test(file);
  const isMd = file.endsWith(".md");
  return (isIndex ? 2 : 0) + (isMd ? 1 : 0);
}

function resolveEntry(
  entry: MetaEntry | undefined,
  fallbackTitle: string
): { title: string; order: number; hidden: boolean } {
  if (entry === undefined) {
    return { title: fallbackTitle, order: DEFAULT_ORDER, hidden: false };
  }
  if (typeof entry === "string") {
    return { title: entry, order: DEFAULT_ORDER, hidden: false };
  }
  return {
    title: entry.title ?? fallbackTitle,
    order: entry.order ?? DEFAULT_ORDER,
    hidden: entry.hidden ?? false,
  };
}

function byOrderThenTitle(a: NavItem, b: NavItem): number {
  return a.order - b.order || a.title.localeCompare(b.title);
}

function newDir(path: string, slug: string[]): Dir {
  return { path, slug, pages: new Map(), dirs: new Map(), meta: { entries: {} } };
}

function dirFor(root: Dir, parts: string[]): Dir {
  let dir = root;
  for (const part of parts) {
    let child = dir.dirs.get(part);
    if (!child) {
      const path = dir.path ? `${dir.path}/${part}` : part;
      child = newDir(path, [...dir.slug, part]);
      dir.dirs.set(part, child);
    }
    dir = child;
  }
  return dir;
}

function buildTree(dir: Dir): NavItem[] {
  const { meta } = dir;
  const items: NavItem[] = [];

  for (const [name, child] of dir.dirs) {
    const entry = resolveEntry(
      meta.entries[name],
      humanizeName(name)
    );
    const children = buildTree(child);
    const folder: NavFolder = {
      type: "folder",
      name,
      title: entry.title,
      order: entry.order,
      hidden: entry.hidden,
      children,
    };
    if (child.index) {
      folder.href = slugToHref(child.slug);
      folder.slug = child.slug;
    }

    if (!entry.hidden || children.some((c) => !c.hidden)) {
      items.push(folder);
    }
  }

  for (const name of dir.pages.keys()) {
    const entry = resolveEntry(meta.entries[name], humanizeName(name));
    const slug = [...dir.slug, name];
    items.push({
      type: "page",
      name,
      title: entry.title,
      href: slugToHref(slug),
      slug,
      order: entry.order,
      hidden: entry.hidden,
    });
  }

  return items.sort(byOrderThenTitle);
}

function flatten(items: NavItem[]): NavPage[] {
  const result: NavPage[] = [];
  for (const item of items) {
    if (item.hidden) {
      if (item.type === "folder") result.push(...flatten(item.children));
      continue;
    }
    if (item.type === "page") {
      result.push(item);
      continue;
    }
    if (item.href && item.slug) {
      result.push({
        type: "page",
        name: item.name,
        title: item.title,
        href: item.href,
        slug: item.slug,
        order: item.order,
        hidden: false,
      });
    }
    result.push(...flatten(item.children));
  }
  return result;
}

/**
 * Reads every file from the source once and builds the page lookup, sidebar
 * tree and reading order.
 */
export function createLoader(source: ContentSource): Loader {
  const root = newDir("", []);
  const bySlug = new Map<string, { file: string; rank: number }>();

  for (const file of source.list()) {
    const parts = file.path.split("/");
    const base = parts.pop()!;
    const dir = dirFor(root, parts);

    if (file.type === "meta") {
      const raw = source.read(file.path);
      if (raw !== null) dir.meta = parseMeta(raw);
      continue;
    }

    const name = base.replace(/\.(mdx|md)$/i, "");
    if (name === "index") {
      if (!dir.index || pathRank(file.path) < pathRank(dir.index)) {
        dir.index = file.path;
      }
    } else {
      const existing = dir.pages.get(name);
      if (!existing || pathRank(file.path) < pathRank(existing)) {
        dir.pages.set(name, file.path);
      }
    }

    const key = pathToSlug(file.path).join("/");
    const rank = pathRank(file.path);
    const current = bySlug.get(key);
    if (!current || rank < current.rank) {
      bySlug.set(key, { file: file.path, rank });
    }
  }

  const pages = new Map<string, DocPage>();
  for (const [key, { file }] of bySlug) {
    const raw = source.read(file);
    if (raw === null) continue;
    const filePath = source.locate(file);
    const { data, content } = matter(raw);
    const frontmatter = data as DocFrontmatter;
    const slug = pathToSlug(file);
    pages.set(key, {
      slug,
      href: slugToHref(slug),
      path: file,
      filePath,
      frontmatter: {
        ...frontmatter,
        title:
          frontmatter.title ??
          (slug.length > 0 ? humanizeName(slug[slug.length - 1]) : "Documentation"),
      },
      content,
      lastModified: source.lastModified?.(file),
    });
  }

  const tree = buildTree(root);
  const flat = flatten(tree);

  return {
    tree,
    pages: [...pages.values()],
    flat,
    getPage: (slug) => pages.get((slug ?? []).join("/")) ?? null,
    getAdjacent(slug) {
      const key = slug.join("/");
      const index = flat.findIndex((p) => p.slug.join("/") === key);
      if (index === -1) return { prev: null, next: null };
      return {
        prev: index > 0 ? flat[index - 1] : null,
        next: index < flat.length - 1 ? flat[index + 1] : null,
      };
    },
  };
}
