"use client";

import { Collapsible } from "@base-ui/react/collapsible";
import { ChevronRight, File as FileIcon, Folder as FolderIcon, FolderOpen } from "lucide-react";
import type { ReactNode } from "react";
import { focusRing } from "@/lib/a11y";
import { booleanProp } from "@/lib/mdx/literal";
import { cn } from "@/lib/utils";

/**
 * A file tree. Write it with `<Folder>` and `<File>`, or as a
 * ```` ```files ```` code block (see `remarkFiles`).
 */
export function Files({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div className="not-prose my-6 rounded-lg border border-border bg-muted/40 p-2 font-mono text-sm">
      <ul aria-label={label ?? "Files"} className="space-y-0.5">
        {children}
      </ul>
    </div>
  );
}

const row = "flex min-h-11 w-full items-center gap-2 rounded-md px-2 text-foreground";

export function File({ name, icon }: { name: string; icon?: ReactNode }) {
  return (
    <li className={row}>
      {icon ?? <FileIcon aria-hidden className="size-4 shrink-0" />}
      <span className="min-w-0 break-all">{name}</span>
    </li>
  );
}

/** A folder; closed unless `defaultOpen`. */
export function Folder({
  name,
  defaultOpen,
  children,
}: {
  name: string;
  defaultOpen?: boolean | string;
  children?: ReactNode;
}) {
  return (
    <li>
      <Collapsible.Root defaultOpen={booleanProp(defaultOpen)}>
        <Collapsible.Trigger className={cn(row, focusRing, "group text-start hover:bg-muted")}>
          <ChevronRight
            aria-hidden
            className="size-3.5 shrink-0 transition-transform group-data-[panel-open]:rotate-90 motion-reduce:transition-none"
          />
          <FolderIcon aria-hidden className="size-4 shrink-0 group-data-[panel-open]:hidden" />
          <FolderOpen aria-hidden className="hidden size-4 shrink-0 group-data-[panel-open]:block" />
          <span className="min-w-0 break-all">{name}</span>
        </Collapsible.Trigger>
        <Collapsible.Panel>
          <ul className="ms-[0.9rem] space-y-0.5 border-s border-border ps-3">{children}</ul>
        </Collapsible.Panel>
      </Collapsible.Root>
    </li>
  );
}
