"use client";

import { Search } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useT } from "@/components/i18n-provider";
import { Kbd, useSearch } from "@/components/search/search-dialog";
import { focusRing } from "@/lib/a11y";
import { cn } from "@/lib/utils";

function isApple() {
  return /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent);
}

/** Header button that opens search, with the shortcut for this platform. */
export function SearchButton({ className }: { className?: string }) {
  const { open } = useSearch();
  const t = useT();
  const apple = useSyncExternalStore(
    () => () => {},
    isApple,
    () => null
  );

  return (
    <button
      type="button"
      onClick={open}
      aria-keyshortcuts={apple === false ? "Control+K /" : "Meta+K /"}
      className={cn(
        focusRing,
        "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-border bg-background px-3 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:justify-start",
        className
      )}
    >
      <Search aria-hidden className="size-4 shrink-0" />
      <span className="sr-only sm:not-sr-only sm:flex-1 sm:text-start">{t("search")}</span>
      {apple === null ? null : (
        <span aria-hidden className="hidden items-center gap-0.5 sm:inline-flex">
          <Kbd>{apple ? "⌘" : "Ctrl"}</Kbd>
          <Kbd>K</Kbd>
        </span>
      )}
    </button>
  );
}
