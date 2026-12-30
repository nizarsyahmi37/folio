import { cloneElement, isValidElement, type ComponentPropsWithoutRef } from "react";
import { CopyButton } from "@/components/docs/mdx/copy-button";
import { cn } from "@/lib/utils";

type PreProps = ComponentPropsWithoutRef<"pre"> & {
  /** "Language:" in the page's language, read before the language name. */
  languageLabel?: string;
  "data-title"?: string;
  "data-language"?: string;
  "data-line-numbers"?: string;
};

/**
 * Code block with an optional title bar, language label and copy button.
 * Replaces `pre` in MDX; the attributes come from the shiki pipeline.
 */
export function CodeBlock({
  children,
  className,
  "data-title": title,
  "data-language": language,
  languageLabel = "Language:",
  ...props
}: PreProps) {
  const header = Boolean(title || language);
  const pre = (
    <pre
      {...props}
      // Scrollable regions must be reachable by keyboard (WCAG 2.1.1).
      tabIndex={0}
      className={cn(
        "folio-code overflow-x-auto py-4 text-sm leading-relaxed text-foreground",
        // Room for the floating copy button.
        !header && "pe-12",
        className
      )}
    >
      {/* Tells the MDX `code` component this is not inline code. */}
      {isValidElement(children)
        ? cloneElement(children as React.ReactElement<{ "data-block"?: string }>, {
            "data-block": "",
          })
        : children}
    </pre>
  );

  if (header) {
    return (
      <figure
        data-code-block
        className="not-prose my-6 overflow-hidden rounded-lg border border-border bg-muted"
      >
        <figcaption className="flex min-h-11 items-center gap-3 border-b border-border ps-4">
          {title ? (
            <span className="min-w-0 flex-1 break-all font-mono text-sm text-foreground">
              {title}
            </span>
          ) : (
            <span className="flex-1" />
          )}
          {language ? (
            <span className="font-mono text-sm text-muted-foreground">
              {title ? <span className="sr-only">{languageLabel} </span> : null}
              {language}
            </span>
          ) : null}
          <CopyButton />
        </figcaption>
        {pre}
      </figure>
    );
  }

  return (
    <div
      data-code-block
      className="not-prose relative my-6 overflow-hidden rounded-lg border border-border bg-muted"
    >
      {pre}
      <CopyButton className="absolute top-0 end-0" />
    </div>
  );
}
