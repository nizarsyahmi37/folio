import { icons } from "lucide-react";
import type { ReactNode } from "react";
import type { NavItem } from "@/lib/source/loader";

/** `book-open`, `book_open` or `BookOpen` → `BookOpen`. */
export function iconKey(name: string): string {
  return name
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join("");
}

function collect(items: NavItem[], names: Set<string>) {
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
export function resolveIcons(tree: NavItem[], extra: (string | undefined)[] = []) {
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
