"use client";

import { useState, type ReactNode } from "react";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { useLocalStorage } from "@/lib/use-local-storage";

export function CodeGroupTabs({
  labels,
  groupId,
  children,
}: {
  labels: string[];
  groupId?: string;
  children: ReactNode[];
}) {
  const [stored, setStored] = useLocalStorage(`folio:tabs:${groupId ?? ""}`);
  const [local, setLocal] = useState(labels[0]);
  const shared = groupId && stored && labels.includes(stored) ? stored : null;
  const value = groupId ? (shared ?? labels[0]) : local;

  return (
    <Tabs
      value={value}
      onValueChange={(next) => {
        if (groupId) setStored(String(next));
        else setLocal(String(next));
      }}
      className="not-prose my-6 overflow-hidden rounded-lg border border-border bg-muted [&_[data-code-block]]:my-0 [&_[data-code-block]]:rounded-none [&_[data-code-block]]:border-0"
    >
      <TabsList aria-label="Code examples">
        {labels.map((label) => (
          <TabsTab key={label} value={label}>
            {label}
          </TabsTab>
        ))}
      </TabsList>
      {children.map((panel, i) => (
        <TabsPanel key={labels[i]} value={labels[i]} keepMounted>
          {panel}
        </TabsPanel>
      ))}
    </Tabs>
  );
}
