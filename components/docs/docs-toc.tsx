"use client";

import { useT } from "@/components/i18n-provider";
import { touchTargetRow } from "@/lib/a11y";
import { useActiveHeading } from "@/lib/use-active-heading";
import { cn } from "@/lib/utils";
import type { DocHeading } from "@/lib/docs";

export function DocsToc({ headings }: { headings: DocHeading[] }) {
  const activeId = useActiveHeading(headings);
  const t = useT();

  if (headings.length === 0) {
    return null;
  }

  return (
    <div className="space-y-2">
      <p
        id="doc-toc-heading"
        className="text-sm font-medium tracking-wide text-muted-foreground uppercase"
      >
        {t("onThisPage")}
      </p>
      <nav aria-labelledby="doc-toc-heading" className="space-y-1.5">
        <ul className="space-y-1.5 text-sm">
          {headings.map((heading) => (
            <li
              key={heading.id}
              className={cn(heading.depth === 3 && "ps-3")}
            >
              <a
                href={`#${heading.id}`}
                aria-current={
                  activeId === heading.id ? "location" : undefined
                }
                className={cn(
                  touchTargetRow,
                  "w-full text-muted-foreground underline decoration-transparent underline-offset-[3px] transition-colors hover:text-foreground hover:decoration-foreground",
                  activeId === heading.id &&
                    "font-medium text-foreground decoration-foreground"
                )}
              >
                {heading.text}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
