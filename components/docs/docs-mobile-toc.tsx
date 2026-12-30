"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { useT } from "@/components/i18n-provider";
import { focusRing, touchTargetRow } from "@/lib/a11y";
import type { DocHeading } from "@/lib/docs";
import { useActiveHeading } from "@/lib/use-active-heading";
import { cn } from "@/lib/utils";

/**
 * "On this page" bar under the header on screens without the side table of
 * contents. Shows the current section; opens to the full list.
 */
export function DocsMobileToc({ headings }: { headings: DocHeading[] }) {
  const activeId = useActiveHeading(headings);
  const [open, setOpen] = useState(false);
  const t = useT();
  if (headings.length === 0) return null;
  const current = headings.find((h) => h.id === activeId);

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="sticky top-14 z-30 mt-4 border-b border-border bg-background xl:hidden"
    >
      <CollapsibleTrigger
        className={cn(
          focusRing,
          "flex min-h-11 w-full items-center gap-2 text-start text-sm text-muted-foreground"
        )}
      >
        <span className="shrink-0 font-medium text-foreground">{t("onThisPage")}</span>
        {current ? (
          <span className="min-w-0 flex-1 break-words">
            <span aria-hidden>· </span>
            {current.text}
          </span>
        ) : (
          <span className="flex-1" />
        )}
        <ChevronDown
          aria-hidden
          className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")}
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <nav aria-label={t("onThisPage")} className="max-h-[50vh] overflow-y-auto pb-3">
          <ul className="space-y-0.5 text-sm">
            {headings.map((heading) => (
              <li key={heading.id} className={cn(heading.depth === 3 && "ps-3")}>
                <a
                  href={`#${heading.id}`}
                  onClick={() => setOpen(false)}
                  aria-current={activeId === heading.id ? "location" : undefined}
                  className={cn(
                    touchTargetRow,
                    "w-full text-muted-foreground hover:bg-muted hover:text-foreground",
                    activeId === heading.id && "font-medium text-foreground"
                  )}
                >
                  {heading.text}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </CollapsibleContent>
    </Collapsible>
  );
}
