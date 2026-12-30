import { icons } from "lucide-react";
import type { ReactNode } from "react";
import { iconKey } from "@/lib/icon-key";
import type { SidebarItem } from "@/lib/nav-tree";

export { iconKey };

function collect(items: SidebarItem[], names: Set<string>) {
  for (const item of items) {
    if ((item.type === "page" || item.type === "folder") && item.icon) names.add(item.icon);
    if (item.type === "folder") collect(item.children, names);
  }
}

/**
 * Renders the Lucide icons named in the tree (and `extra`) on the server,
 * so the client bundle only carries the icons a site uses. Unknown names
 * are skipped.
 */
export function resolveIcons(tree: SidebarItem[], extra: (string | undefined)[] = []) {
  const names = new Set<string>();
  collect(tree, names);
  for (const name of extra) if (name) names.add(name);
  const resolved: Record<string, ReactNode> = {};
  for (const name of names) {
    const Icon = icons[iconKey(name) as keyof typeof icons];
    if (Icon) resolved[name] = <Icon aria-hidden className="size-4 shrink-0" />;
  }
  return resolved;
}
