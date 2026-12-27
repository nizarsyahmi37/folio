import { SquarePen } from "lucide-react";
import { DocFeedback } from "@/components/docs/doc-feedback";
import type { DocPage } from "@/lib/docs";
import { isFeedbackEnabled } from "@/lib/feedback/send";
import { siteConfig } from "@/lib/site-config";

/** Last updated date, "Edit on GitHub" and page feedback. */
export function DocFooter({ doc }: { doc: DocPage }) {
  const { repo } = siteConfig;
  const editUrl = repo
    ? `https://github.com/${repo.owner}/${repo.name}/edit/${repo.branch}/${repo.dir}/${doc.path}`
    : null;
  const feedback = isFeedbackEnabled();
  const updated = doc.lastModified;

  if (!editUrl && !updated && !feedback) return null;

  return (
    <footer className="mt-12 space-y-6 border-t border-border pt-6">
      {editUrl || updated ? (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm text-muted-foreground">
          {updated ? (
            <p>
              Last updated{" "}
              <time dateTime={updated.toISOString()} className="text-foreground">
                {updated.toLocaleDateString("en", {
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                  timeZone: "UTC",
                })}
              </time>
            </p>
          ) : null}
          {editUrl ? (
            <a
              href={editUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2 text-foreground underline decoration-border underline-offset-[3px] hover:decoration-foreground"
            >
              <SquarePen aria-hidden className="size-4" />
              Edit this page on GitHub
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ) : null}
        </div>
      ) : null}
      {feedback ? <DocFeedback url={doc.href} /> : null}
    </footer>
  );
}
