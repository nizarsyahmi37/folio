"use client";

import { X } from "lucide-react";
import { focusRing, touchTarget } from "@/lib/a11y";
import { writeLocalStorage } from "@/lib/use-local-storage";
import { cn } from "@/lib/utils";

export function BannerDismiss({ storageKey, label = "Dismiss announcement" }: { storageKey: string; label?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => {
        writeLocalStorage(storageKey, "1");
        document.documentElement.setAttribute("data-banner-hidden", "");
        document.getElementById("main-content")?.focus();
      }}
      className={cn(
        touchTarget,
        focusRing,
        "absolute top-0 end-1 rounded-md text-muted-foreground hover:bg-background hover:text-foreground"
      )}
    >
      <X aria-hidden className="size-4" />
    </button>
  );
}
