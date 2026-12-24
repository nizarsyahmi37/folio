import type { NavFolder, NavItem } from "@/lib/source/loader";

/** True when `pathname` is the folder's page or any page inside it. */
export function containsPath(item: NavItem, pathname: string): boolean {
  if (item.type === "page" || item.type === "link") return item.href === pathname;
  if (item.type !== "folder") return false;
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
