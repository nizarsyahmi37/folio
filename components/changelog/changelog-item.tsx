import { Link2 } from "lucide-react";
import type { ReactNode } from "react";
import { focusRing } from "@/lib/a11y";
import { formatDate } from "@/lib/blog";
import type { ChangelogEntry } from "@/lib/changelog";
import { cn } from "@/lib/utils";

/** The list the changelog's entries sit in, on a line down its side. */
export function ChangelogList({ children }: { children: ReactNode }) {
  return <ol className="mt-12 space-y-16 border-s border-border">{children}</ol>;
}

/**
 * One changelog entry as the changelog page shows it, around content
 * already rendered: the page and the editor's preview use it.
 */
export function ChangelogItem({ entry, content }: { entry: ChangelogEntry; content: ReactNode }) {
  return (
    <li className="relative ps-8">
      <span aria-hidden className="absolute top-2 -start-[5px] size-2.5 rounded-full bg-foreground" />
      <article aria-labelledby={entry.id} className="scroll-mt-24">
        <p className="text-sm text-muted-foreground">
          <time dateTime={entry.date.toISOString()}>{formatDate(entry.date)}</time>
          {entry.frontmatter.version ? <> · Version {entry.frontmatter.version}</> : null}
        </p>
        <h2 id={entry.id} className="mt-2 scroll-mt-24 font-serif text-2xl font-medium tracking-tight text-foreground">
          <a href={`#${entry.id}`} className={cn(focusRing, "group inline-flex items-baseline gap-2")}>
            {entry.frontmatter.title}
            <Link2 aria-hidden className="size-4 self-center text-muted-foreground opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" />
            <span className="sr-only"> (link to this entry)</span>
          </a>
        </h2>
        {entry.frontmatter.description ? <p className="mt-2 text-muted-foreground">{entry.frontmatter.description}</p> : null}
        <div className="folio-prose mt-6">{content}</div>
      </article>
    </li>
  );
}
