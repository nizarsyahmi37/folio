"use client";

import { useEffect, useState } from "react";
import type { SidebarItem } from "@/lib/nav-tree";
import type { SearchIndex } from "@/lib/search/types";

/** What `GET /api/viewer` returns for a signed-in reader (or in draft mode). */
export type ViewerData = {
  viewer: { name: string | null } | null;
  tree?: SidebarItem[];
  index?: SearchIndex;
};

const requests = new Map<string, Promise<ViewerData | null>>();

/**
 * The reader's own view of the docs, fetched once per page load. The pages
 * themselves are static and the same for everyone; this adds the pages
 * only this reader may see.
 */
export function loadViewer(lang: string): Promise<ViewerData | null> {
  let request = requests.get(lang);
  if (!request) {
    request = fetch(`/api/viewer?lang=${encodeURIComponent(lang)}`, { credentials: "same-origin", cache: "no-store" })
      .then((response) => (response.ok ? (response.json() as Promise<ViewerData>) : null))
      .catch(() => null);
    requests.set(lang, request);
  }
  return request;
}

/** The sidebar tree: the public one, replaced by the reader's when `enabled`. */
export function useViewerTree(tree: SidebarItem[], lang: string, enabled: boolean): SidebarItem[] {
  const [own, setOwn] = useState<SidebarItem[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    loadViewer(lang).then((data) => {
      if (live && data?.tree) setOwn(data.tree);
    });
    return () => {
      live = false;
    };
  }, [enabled, lang]);
  return enabled && own ? own : tree;
}

const navRequests = new Map<string, Promise<SidebarItem[] | null>>();

/**
 * The whole sidebar, when the page came with only its top levels
 * (`url` set, see trimNavTree): loaded once and kept while the reader
 * moves between pages.
 */
export function useFullTree(tree: SidebarItem[], url: string | undefined): SidebarItem[] {
  const [full, setFull] = useState<{ url: string; tree: SidebarItem[] } | null>(null);
  useEffect(() => {
    if (!url) return;
    let live = true;
    let request = navRequests.get(url);
    if (!request) {
      request = fetch(url)
        .then((response) => (response.ok ? (response.json() as Promise<SidebarItem[]>) : null))
        .catch(() => null);
      navRequests.set(url, request);
    }
    request.then((loaded) => {
      if (live && loaded) setFull({ url, tree: loaded });
    });
    return () => {
      live = false;
    };
  }, [url]);
  return url && full?.url === url ? full.tree : tree;
}
