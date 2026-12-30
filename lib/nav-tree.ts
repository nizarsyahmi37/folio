import type { NavFolder, NavItem } from "@/lib/source/loader";

/** True when `pathname` is the folder's page or any page inside it. */
export function containsPath(item: NavItem, pathname: string): boolean {
  if (item.type === "page" || item.type === "link") return item.href === pathname;
  if (item.type !== "folder") return false;
  if (item.trimmed) return item.href === pathname || pathname.startsWith(item.trimmed.prefix);
  return item.href === pathname || item.children.some((child) => containsPath(child, pathname));
}

/** Top-level folders marked `"root": true` in their meta.json. */
export function getRoots(tree: NavItem[]): NavFolder[] {
  return tree.filter(
    (item): item is NavFolder => item.type === "folder" && item.root === true && !item.hidden
  );
}

/** First page a root section links to: its index, or its first page. */
export function rootHref(folder: NavFolder): string | undefined {
  if (folder.href) return folder.href;
  if (folder.trimmed) return folder.trimmed.first;
  for (const child of folder.children) {
    if (child.hidden) continue;
    if (child.type === "page") return child.href;
    if (child.type === "folder") {
      const href = rootHref(child);
      if (href) return href;
    }
  }
  return undefined;
}

/** The items the sidebar shows: the active root section, or everything else. */
export function sidebarItems(tree: NavItem[], pathname: string) {
  const roots = getRoots(tree);
  const active = roots.find((root) => containsPath(root, pathname));
  if (active) return { roots, active, items: active.children };
  return { roots, active: undefined, items: tree.filter((item) => !roots.includes(item as NavFolder)) };
}

/**
 * Sidebars up to this many entries are sent whole with every page. A larger
 * one would make every page heavier as the site grows, so pages carry only
 * its top levels and the browser loads the rest once (/docs-nav/<lang>.json).
 */
export const INLINE_NAV_LIMIT = 200;

function countItems(items: NavItem[]): number {
  return items.reduce((sum, item) => sum + 1 + (item.type === "folder" ? countItems(item.children) : 0), 0);
}

function hrefsIn(items: NavItem[], into: string[] = []): string[] {
  for (const item of items) {
    if (item.type === "page" || (item.type === "link" && !item.external)) into.push(item.href);
    if (item.type === "folder") {
      if (item.href) into.push(item.href);
      hrefsIn(item.children, into);
    }
  }
  return into;
}

/** The longest path prefix (ending in `/`) the hrefs share. */
function sharedPrefix(hrefs: string[]): string {
  if (hrefs.length === 0) return "";
  let prefix = hrefs[0];
  for (const href of hrefs) {
    while (!href.startsWith(prefix)) prefix = prefix.slice(0, -1);
  }
  return prefix.slice(0, prefix.lastIndexOf("/") + 1);
}

/**
 * The sidebar a page is sent with. Returns the tree as it is when it has at
 * most `limit` entries. Otherwise opens folders level by level, smaller ones
 * first, while the total stays within `limit`; the others keep their title
 * and lose their pages (marked `trimmed`). A folder whose pages share no
 * path of their own is always kept whole, so `containsPath` stays exact.
 */
export function trimNavTree(tree: NavItem[], limit = INLINE_NAV_LIMIT): { tree: NavItem[]; trimmed: boolean } {
  if (countItems(tree) <= limit) return { tree, trimmed: false };

  const all = hrefsIn(tree);
  const prefixes = new Map<NavFolder, string>();
  const trimmable = (folder: NavFolder) => {
    const inside = new Set(hrefsIn(folder.children));
    const prefix = sharedPrefix([...inside]);
    if (inside.size === 0 || prefix.split("/").length < 4) return false;
    if (all.some((href) => href.startsWith(prefix) && !inside.has(href) && href !== folder.href)) return false;
    prefixes.set(folder, prefix);
    return true;
  };

  const open = new Set<NavFolder>();
  let used = tree.length;
  let level = tree.filter((item): item is NavFolder => item.type === "folder");
  while (level.length) {
    const next: NavFolder[] = [];
    for (const folder of [...level].sort((a, b) => a.children.length - b.children.length)) {
      if (used + folder.children.length > limit && trimmable(folder)) continue;
      used += folder.children.length;
      open.add(folder);
      next.push(...folder.children.filter((item): item is NavFolder => item.type === "folder"));
    }
    level = next;
  }

  const copy = (items: NavItem[]): NavItem[] =>
    items.map((item) => {
      if (item.type !== "folder") return item;
      if (open.has(item)) return { ...item, children: copy(item.children) };
      return { ...item, children: [], trimmed: { prefix: prefixes.get(item)!, first: rootHref(item) } };
    });
  return { tree: copy(tree), trimmed: true };
}
