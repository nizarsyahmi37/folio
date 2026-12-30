import { splitFrontmatter } from "@/lib/frontmatter";
import { canRead, normalizeAccess, type PageAccess, type Viewer } from "./access";
import { parseMeta, type FolderMeta, type MetaEntry } from "./meta";
import { parseFrontmatter, type DocFrontmatter } from "./schema";
import type { ContentSource } from "./types";

export type DocPage = {
  slug: string[];
  href: string;
  /** Path inside the content folder, e.g. `guides/setup.mdx` or `guides/setup.fr.mdx`. */
  path: string;
  /** Where the file lives (absolute path for the file system source). */
  filePath: string;
  frontmatter: DocFrontmatter & { title: string };
  content: string;
  lastModified?: Date;
  /** The language the page is written in, when the source has translations. */
  language?: string;
  /** Who may read it, from its frontmatter or its folders' meta.json; unset is public. */
  access?: PageAccess;
};

export type NavPage = {
  type: "page";
  name: string;
  title: string;
  href: string;
  slug: string[];
  order: number;
  hidden: boolean;
  /** Lucide icon name from the page's frontmatter. */
  icon?: string;
  /** HTTP method of an API reference page, from its frontmatter. */
  method?: string;
};

export type NavFolder = {
  type: "folder";
  /** Folder path inside the source, e.g. `guides/advanced`. Unique. */
  id: string;
  name: string;
  title: string;
  href?: string;
  slug?: string[];
  order: number;
  hidden: boolean;
  /** Top-level section, for section tabs. */
  root?: boolean;
  /** Expanded in the sidebar even when no page inside is active. */
  defaultOpen?: boolean;
  icon?: string;
  children: NavItem[];
  /**
   * Set when the folder was sent without its pages (see trimNavTree in
   * lib/nav-tree.ts): every page inside starts with `prefix`, and `first`
   * is the first one the folder links to.
   */
  trimmed?: { prefix: string; first?: string };
};

export type NavSeparator = {
  type: "separator";
  name: string;
  title: string;
  order: number;
  hidden: false;
};

export type NavLink = {
  type: "link";
  name: string;
  title: string;
  href: string;
  external: boolean;
  order: number;
  hidden: false;
};

export type NavItem = NavPage | NavFolder | NavSeparator | NavLink;

export type Loader = {
  /** Sidebar tree. */
  tree: NavItem[];
  /** Every page, including ones hidden from the sidebar. */
  pages: DocPage[];
  getPage(slug: string[]): DocPage | null;
  /** Pages in reading order, for previous / next links. */
  flat: NavPage[];
  getAdjacent(slug: string[]): { prev: NavPage | null; next: NavPage | null };
  /** Folders above a page in the sidebar tree, outermost first. */
  getBreadcrumbs(slug: string[]): Breadcrumb[];
};

export type Breadcrumb = { title: string; href?: string };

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

export function slugToHref(slug: string[], baseUrl = "/docs"): string {
  return slug.length === 0 ? baseUrl : `${baseUrl}/${slug.join("/")}`;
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

type MetaOf = (file: string) => { icon?: string; method?: string } | undefined;

function buildTree(dir: Dir, metaOf: MetaOf, baseUrl: string): NavItem[] {
  const { meta } = dir;
  const items: NavItem[] = [];

  for (const [name, child] of dir.dirs) {
    const entry = resolveEntry(
      meta.entries[name],
      child.meta.title ?? humanizeName(name)
    );
    const children = buildTree(child, metaOf, baseUrl);
    // Nothing left to show: every page inside is hidden from this reader.
    if (children.length === 0 && !child.index) continue;
    const folder: NavFolder = {
      type: "folder",
      id: child.path,
      name,
      title: entry.title,
      order: entry.order,
      hidden: entry.hidden,
      children,
    };
    if (child.index) {
      folder.href = slugToHref(child.slug, baseUrl);
      folder.slug = child.slug;
    }
    if (child.meta.root) folder.root = true;
    if (child.meta.defaultOpen) folder.defaultOpen = true;
    const icon = child.meta.icon ?? (child.index ? metaOf(child.index)?.icon : undefined);
    if (icon) folder.icon = icon;

    if (!entry.hidden || children.some((c) => !c.hidden)) {
      items.push(folder);
    }
  }

  for (const [name, file] of dir.pages) {
    const entry = resolveEntry(meta.entries[name], humanizeName(name));
    const slug = [...dir.slug, name];
    const page: NavPage = {
      type: "page",
      name,
      title: entry.title,
      href: slugToHref(slug, baseUrl),
      slug,
      order: entry.order,
      hidden: entry.hidden,
    };
    const { icon, method } = metaOf(file) ?? {};
    if (icon) page.icon = icon;
    if (method) page.method = method.toUpperCase();
    items.push(page);
  }

  items.sort(byOrderThenTitle);
  return meta.pages ? applyPagesOrder(items, meta.pages) : items;
}

function applyPagesOrder(
  items: NavItem[],
  pages: NonNullable<FolderMeta["pages"]>
): NavItem[] {
  const byName = new Map(items.map((item) => [item.name, item]));
  const listed = new Set(
    pages.flatMap((p) => (p.type === "name" ? [p.name] : []))
  );
  const rest = items.filter((item) => !listed.has(item.name));
  const result: NavItem[] = [];

  pages.forEach((p, i) => {
    if (p.type === "name") {
      const item = byName.get(p.name);
      if (item) result.push(item);
    } else if (p.type === "rest") {
      result.push(...rest);
    } else if (p.type === "separator") {
      result.push({
        type: "separator",
        name: `---${i}`,
        title: p.title,
        order: DEFAULT_ORDER,
        hidden: false,
      });
    } else {
      result.push({
        type: "link",
        name: `link-${i}`,
        title: p.title,
        href: p.href,
        external: /^[a-z][a-z\d+.-]*:/i.test(p.href),
        order: DEFAULT_ORDER,
        hidden: false,
      });
    }
  });

  return result;
}

function flatten(items: NavItem[]): NavPage[] {
  const result: NavPage[] = [];
  for (const item of items) {
    if (item.type === "separator" || item.type === "link") continue;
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
        ...(item.icon ? { icon: item.icon } : {}),
      });
    }
    result.push(...flatten(item.children));
  }
  return result;
}

/** The folders leading to the page or folder index with this slug. */
function findTrail(items: NavItem[], key: string, trail: NavFolder[] = []): NavFolder[] | null {
  for (const item of items) {
    if (item.type === "page" && item.slug.join("/") === key) return trail;
    if (item.type !== "folder") continue;
    if (item.slug && item.slug.join("/") === key) return trail;
    const found = findTrail(item.children, key, [...trail, item]);
    if (found) return found;
  }
  return null;
}

export type LoaderOptions = {
  /** Where the pages are served, e.g. `/docs` or `/fr/docs`. */
  baseUrl?: string;
  /**
   * Whose view of the docs to build: pages this reader may not read are
   * left out of the pages, the sidebar and the reading order. `null` is a
   * signed-out reader. Leave it out for every page.
   */
  viewer?: Viewer;
  /** Keep pages with `draft: true`. Default true. */
  drafts?: boolean;
};

/** The `access` a page gets from the meta.json files above it, nearest first. */
function inheritedAccess(root: Dir, file: string): PageAccess {
  const parts = file.split("/").slice(0, -1);
  const chain: Dir[] = [root];
  let dir = root;
  for (const part of parts) {
    const child = dir.dirs.get(part);
    if (!child) break;
    chain.push((dir = child));
  }
  for (const folder of chain.reverse()) {
    if (folder.meta.access !== undefined) return normalizeAccess(folder.meta.access);
  }
  return undefined;
}

/** Takes a page out of the folder it was listed in, so the sidebar leaves it out. */
function removeFromTree(root: Dir, file: string) {
  const parts = file.split("/");
  const base = parts.pop()!;
  let dir: Dir | undefined = root;
  for (const part of parts) dir = dir?.dirs.get(part);
  if (!dir) return;
  if (dir.index === file) dir.index = undefined;
  const name = base.replace(/\.(mdx|md)$/i, "");
  if (dir.pages.get(name) === file) dir.pages.delete(name);
}

/**
 * Reads every file from the source once and builds the page lookup, sidebar
 * tree and reading order. Throws on invalid frontmatter or meta.json, naming
 * the file.
 */
export function createLoader(source: ContentSource, options: LoaderOptions = {}): Loader {
  const { baseUrl = "/docs", drafts = true } = options;
  const root = newDir("", []);
  const bySlug = new Map<string, { file: string; rank: number }>();
  // Every file behind a slug (`a.mdx` and `a/index.mdx`), so a hidden page leaves no trace.
  const filesOf = new Map<string, string[]>();

  for (const file of source.list()) {
    const parts = file.path.split("/");
    const base = parts.pop()!;
    const dir = dirFor(root, parts);

    if (file.type === "meta") {
      // `meta.fr.json` is read through a localized source, as `meta.json`.
      if (base !== "meta.json") continue;
      const raw = source.read(file.path);
      if (raw !== null) dir.meta = parseMeta(raw, source.locate(file.path));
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
    filesOf.set(key, [...(filesOf.get(key) ?? []), file.path]);
    const rank = pathRank(file.path);
    const current = bySlug.get(key);
    if (!current || rank < current.rank) {
      bySlug.set(key, { file: file.path, rank });
    }
  }

  const pages = new Map<string, DocPage>();
  const byFile = new Map<string, DocPage>();
  for (const [key, { file }] of bySlug) {
    const raw = source.read(file);
    if (raw === null) continue;
    const filePath = source.locate(file);
    const { data, content } = splitFrontmatter(raw, filePath);
    const frontmatter = parseFrontmatter(data, filePath);
    const slug = pathToSlug(file);
    const page: DocPage = {
      slug,
      href: slugToHref(slug, baseUrl),
      path: source.resolve?.(file) ?? file,
      filePath,
      frontmatter: {
        ...frontmatter,
        title:
          frontmatter.title ??
          (slug.length > 0 ? humanizeName(slug[slug.length - 1]) : "Documentation"),
      },
      content,
      lastModified: source.lastModified?.(file),
    };
    const language = source.languageOf?.(file);
    if (language) page.language = language;
    const access = frontmatter.access !== undefined ? normalizeAccess(frontmatter.access) : inheritedAccess(root, file);
    if (access) page.access = access;
    const hidden =
      (!drafts && frontmatter.draft === true) || ("viewer" in options && !canRead(access, options.viewer ?? null));
    if (hidden) {
      for (const other of filesOf.get(key) ?? [file]) removeFromTree(root, other);
      continue;
    }
    pages.set(key, page);
    byFile.set(file, page);
  }

  const tree = buildTree(root, (file) => byFile.get(file)?.frontmatter, baseUrl);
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
    getBreadcrumbs(slug) {
      const trail = findTrail(tree, slug.join("/")) ?? [];
      return trail.map((folder) => (folder.href ? { title: folder.title, href: folder.href } : { title: folder.title }));
    },
  };
}
