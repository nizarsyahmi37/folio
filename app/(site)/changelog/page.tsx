import { Link2, Rss } from "lucide-react";
import { focusRing } from "@/lib/a11y";
import { formatDate } from "@/lib/blog";
import { getChangelog } from "@/lib/changelog";
import { compileDoc } from "@/lib/mdx/compile";
import { pageMetadata } from "@/lib/seo";
import { siteConfig } from "@/lib/site-config";
import { cn } from "@/lib/utils";

const description = `What's new in ${siteConfig.name}.`;

export const metadata = {
  ...pageMetadata({ title: "Changelog", description, href: "/changelog" }),
  alternates: { canonical: "/changelog", types: { "application/rss+xml": "/changelog/rss.xml" } },
};

export default async function ChangelogPage() {
  const entries = [];
  for (const entry of getChangelog()) {
    entries.push({ entry, ...(await compileDoc(entry.content, entry.filePath)) });
  }
  const math = entries.some((e) => e.math);

  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      {math ? (
        // eslint-disable-next-line @next/next/no-css-tags -- loaded only when an entry has math
        <link rel="stylesheet" href="/katex/katex.min.css" precedence="default" />
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-3">
          <h1 className="font-serif text-4xl font-medium tracking-tight text-foreground">Changelog</h1>
          <p className="text-lg text-muted-foreground">{description}</p>
        </div>
        <a
          href="/changelog/rss.xml"
          className={cn(focusRing, "inline-flex min-h-11 items-center gap-2 text-sm text-foreground underline decoration-border underline-offset-[3px] hover:decoration-foreground")}
        >
          <Rss aria-hidden className="size-4" />
          RSS feed
        </a>
      </div>
      {entries.length === 0 ? <p className="mt-10 text-muted-foreground">Nothing here yet.</p> : null}
      <ol className="mt-12 space-y-16 border-s border-border">
        {entries.map(({ entry, content }) => (
          <li key={entry.id} className="relative ps-8">
            <span aria-hidden className="absolute top-2 -start-[5px] size-2.5 rounded-full bg-foreground" />
            <article aria-labelledby={entry.id} className="scroll-mt-24">
              <p className="text-sm text-muted-foreground">
                <time dateTime={entry.date.toISOString()}>{formatDate(entry.date)}</time>
                {entry.frontmatter.version ? <> · Version {entry.frontmatter.version}</> : null}
              </p>
              <h2 id={entry.id} className="mt-2 scroll-mt-24 font-serif text-2xl font-medium tracking-tight text-foreground">
                <a
                  href={`#${entry.id}`}
                  className={cn(focusRing, "group inline-flex items-baseline gap-2")}
                >
                  {entry.frontmatter.title}
                  <Link2 aria-hidden className="size-4 self-center text-muted-foreground opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" />
                  <span className="sr-only"> (link to this entry)</span>
                </a>
              </h2>
              {entry.frontmatter.description ? (
                <p className="mt-2 text-muted-foreground">{entry.frontmatter.description}</p>
              ) : null}
              <div className="folio-prose mt-6">{content}</div>
            </article>
          </li>
        ))}
      </ol>
    </div>
  );
}
