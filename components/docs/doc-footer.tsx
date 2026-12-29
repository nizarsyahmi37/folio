import { SquarePen } from "lucide-react";
import { DocFeedback } from "@/components/docs/doc-feedback";
import { contentConfig } from "@/lib/content-config";
import type { DocPage } from "@/lib/docs";
import { i18n } from "@/lib/i18n";
import { createTranslator } from "@/lib/i18n/messages";
import { isFeedbackEnabled } from "@/lib/feedback/send";
import { siteConfig } from "@/lib/site-config";

/** Last updated date, "Edit on GitHub" and page feedback. */
export function DocFooter({ doc, lang = i18n.defaultLanguage }: { doc: DocPage; lang?: string }) {
  const { repo } = siteConfig;
  const t = createTranslator(lang);
  // Pages from another content source are edited there, not on GitHub.
  const editUrl = repo && contentConfig.source.type === "fs"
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
              {t("lastUpdated")}{" "}
              <time dateTime={updated.toISOString()} className="text-foreground">
                {updated.toLocaleDateString(lang, {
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
              {t("editPage")}
              <span className="sr-only"> {t("newTab")}</span>
            </a>
          ) : null}
        </div>
      ) : null}
      {feedback ? <DocFeedback url={doc.href} /> : null}
    </footer>
  );
}
