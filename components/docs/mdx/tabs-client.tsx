"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { useHash } from "@/lib/use-hash";
import { useSharedValue } from "@/lib/use-shared-value";

export function TabsClient({
  labels,
  ids,
  groupId,
  persist,
  defaultIndex,
  label,
  children,
}: {
  labels: string[];
  ids: (string | undefined)[];
  groupId?: string;
  persist: boolean;
  defaultIndex: number;
  label?: string;
  children: ReactNode[];
}) {
  const fallback = labels[defaultIndex] ?? labels[0];
  const [shared, setShared] = useSharedValue(`folio:tabs:${groupId ?? ""}`, persist);
  const [local, setLocal] = useState(fallback);
  // `#id` in the URL opens the tab with that id, until another is chosen.
  const hash = useHash();
  const [dismissed, setDismissed] = useState<string | null>(null);
  const hashIndex = hash && hash !== dismissed ? ids.indexOf(hash) : -1;
  const hashed = hashIndex === -1 ? null : labels[hashIndex];

  useEffect(() => {
    if (hashIndex !== -1) document.getElementById(hash)?.scrollIntoView();
  }, [hash, hashIndex]);

  const select = (next: string) => {
    setDismissed(hash);
    if (groupId) setShared(next);
    else setLocal(next);
  };

  const group = groupId && shared && labels.includes(shared) ? shared : null;
  const value = hashed ?? (groupId ? (group ?? fallback) : local);

  return (
    <Tabs
      value={value}
      onValueChange={(next) => {
        const index = labels.indexOf(String(next));
        select(String(next));
        // Keep the URL pointing at the tab, when it has an id.
        if (ids[index]) {
          history.replaceState(null, "", `#${ids[index]}`);
          setDismissed(null);
        }
      }}
      className="not-prose my-6 rounded-lg border border-border"
    >
      <TabsList aria-label={label ?? "Tabs"}>
        {labels.map((tab) => (
          <TabsTab key={tab} value={tab}>
            {tab}
          </TabsTab>
        ))}
      </TabsList>
      {children.map((panel, i) => (
        <TabsPanel
          key={labels[i]}
          value={labels[i]}
          keepMounted
          className="folio-prose px-5 py-4 data-[hidden]:hidden [&>:nth-child(2)]:mt-0"
        >
          {/* The link target. Not the panel's own id: the tab points at that one (aria-controls). */}
          <span id={ids[i]} aria-hidden className="block scroll-mt-28" />
          {panel}
        </TabsPanel>
      ))}
    </Tabs>
  );
}
