import { Rss } from "lucide-react";
import { ChangelogItem, ChangelogList } from "@/components/changelog/changelog-item";
import { focusRing } from "@/lib/a11y";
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
      <ChangelogList>
        {entries.map(({ entry, content }) => (
          <ChangelogItem key={entry.id} entry={entry} content={content} />
        ))}
      </ChangelogList>
    </div>
  );
}
