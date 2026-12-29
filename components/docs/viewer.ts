"use client";

import { useEffect, useState } from "react";
import type { NavItem } from "@/lib/docs";
import type { SearchIndex } from "@/lib/search/types";

/** What `GET /api/viewer` returns for a signed-in reader (or in draft mode). */
export type ViewerData = {
  viewer: { name: string | null } | null;
  tree?: NavItem[];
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
export function useViewerTree(tree: NavItem[], lang: string, enabled: boolean): NavItem[] {
  const [own, setOwn] = useState<NavItem[] | null>(null);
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
