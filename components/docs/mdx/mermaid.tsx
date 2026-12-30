"use client";

import { useTheme } from "next-themes";
import { useEffect, useId, useState } from "react";
import { useT } from "@/components/i18n-provider";
import { focusRing } from "@/lib/a11y";
import { cn } from "@/lib/utils";

/** Mermaid's own accessibility lines: `accTitle: …` and `accDescr: …` or `accDescr { … }`. */
export function diagramText(chart: string): { title?: string; description?: string } {
  const title = chart.match(/^\s*accTitle\s*:\s*(.+)$/m)?.[1].trim();
  const description = (chart.match(/^\s*accDescr\s*\{([\s\S]*?)\}/m)?.[1] ?? chart.match(/^\s*accDescr\s*:\s*(.+)$/m)?.[1])
    ?.replace(/\s+/g, " ")
    .trim();
  return { title, description };
}

/**
 * A Mermaid diagram from a ```` ```mermaid ```` block. Mermaid (a large
 * library) loads only on pages that have one, and the diagram redraws when
 * the theme changes. Until then, and without JavaScript, the source shows.
 *
 * Screen readers get the diagram's `accTitle` as its name and `accDescr` as
 * its description; without them, only "Diagram". Say in the text around it
 * what it shows too (`npm run check:content` warns when both are missing).
 */
export function Mermaid({ chart, title }: { chart: string; title?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const t = useT();
  const text = diagramText(chart);
  const { resolvedTheme } = useTheme();
  const [result, setResult] = useState<{ svg: string; key: string } | { error: string; key: string } | null>(null);
  const key = `${resolvedTheme}:${chart}`;

  useEffect(() => {
    let cancelled = false;
    import("mermaid").then(async ({ default: mermaid }) => {
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        theme: resolvedTheme === "dark" ? "dark" : "neutral",
        fontFamily: "inherit",
      });
      try {
        const { svg } = await mermaid.render(`mermaid-${id}`, chart);
        if (!cancelled) setResult({ svg, key });
      } catch (error) {
        if (!cancelled) setResult({ error: error instanceof Error ? error.message : String(error), key });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [chart, id, key, resolvedTheme]);

  const current = result?.key === key ? result : null;
  if (current && "svg" in current) {
    return (
      <figure className="not-prose my-6">
        <div
          role="img"
          aria-label={title ?? text.title ?? t("diagram")}
          aria-describedby={text.description ? `mermaid-${id}-desc` : undefined}
          // A wide diagram scrolls sideways: keyboard users scroll it once it has focus.
          tabIndex={0}
          className={cn(focusRing, "flex justify-center overflow-x-auto rounded-lg border border-border bg-background p-4 [&_svg]:h-auto [&_svg]:max-w-full")}
          dangerouslySetInnerHTML={{ __html: current.svg.replace("<svg ", '<svg aria-hidden="true" ') }}
        />
        {text.description ? (
          <figcaption id={`mermaid-${id}-desc`} className="sr-only">
            {text.description}
          </figcaption>
        ) : null}
      </figure>
    );
  }

  return (
    <figure
      tabIndex={0}
      aria-label={title ?? text.title ?? t("diagram")}
      className={cn(focusRing, "not-prose my-6 overflow-x-auto rounded-lg border border-border bg-muted p-4")}
    >
      <pre className="font-mono text-sm text-foreground">
        <code>{chart}</code>
      </pre>
      {current && "error" in current ? (
        <figcaption role="alert" className="mt-2 text-sm text-foreground">
          {t("diagramFailed", { error: current.error })}
        </figcaption>
      ) : null}
    </figure>
  );
}
