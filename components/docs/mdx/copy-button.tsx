"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/i18n-provider";
import { focusRing, touchTarget } from "@/lib/a11y";
import { cn } from "@/lib/utils";

/** Copies the text of the `<pre>` in the same code block. */
export function CopyButton({ className }: { className?: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [copied, setCopied] = useState(false);
  const t = useT();

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    const pre = ref.current?.closest("[data-code-block]")?.querySelector("pre");
    if (!pre) return;
    // Lines removed in a diff are not part of the code to copy.
    const lines = [...pre.querySelectorAll<HTMLElement>(".line")];
    const text = lines.length
      ? lines
          .filter((line) => !line.classList.contains("remove"))
          // Notation comments leave a trailing space behind.
          .map((line) => (line.textContent ?? "").trimEnd())
          .join("\n")
      : (pre.textContent ?? "").replace(/\n$/, "");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <button
        ref={ref}
        type="button"
        onClick={copy}
        aria-label={copied ? t("copied") : t("copyCode")}
        className={cn(
          touchTarget,
          focusRing,
          "rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground print:hidden",
          className
        )}
      >
        {copied ? (
          <Check aria-hidden className="size-4" />
        ) : (
          <Copy aria-hidden className="size-4" />
        )}
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? t("copiedToClipboard") : ""}
      </span>
    </>
  );
}
