import type { Metadata } from "next";
import { getDocs } from "@/lib/docs";
import { i18n } from "@/lib/i18n";
import { getMessages } from "@/lib/i18n/messages";
import { readingOrder } from "@/lib/markdown/llms";
import { compileDoc } from "@/lib/mdx/compile";
import { siteConfig } from "@/lib/site-config";

// Every docs page on one page, in reading order, for printing and for
// `npm run export:pdf`. Kept out of search engines.

export const metadata: Metadata = {
  title: `${siteConfig.name} — all pages`,
  robots: { index: false, follow: false },
};

export default async function PrintPage() {
  const docs = getDocs();
  const pages = readingOrder(docs.flat, docs.pages);
  // One page at a time: in parallel, each cached render can run past the
  // prerender's time limit on a slow machine.
  const rendered = [];
  for (const page of pages) {
    rendered.push({ page, ...(await compileDoc(page.content, page.filePath)) });
  }
  const math = rendered.some((r) => r.math);
  const id = (slug: string[]) => `page-${slug.join("-") || "index"}`;
  // Each section is a landmark, so it needs a name of its own: pages that
  // share a title (generated API pages, say) also get their path.
  const titles = new Map<string, number>();
  // Screen readers, like axe, don't tell "note" from "Note".
  const key = (title: string) => title.toLowerCase();
  for (const page of pages) titles.set(key(page.frontmatter.title), (titles.get(key(page.frontmatter.title)) ?? 0) + 1);
  const label = (page: (typeof pages)[number]) =>
    titles.get(key(page.frontmatter.title))! > 1 ? `${page.frontmatter.title} (${page.slug.join(" / ")})` : page.frontmatter.title;

  return (
    <main id="main-content" tabIndex={-1} className="folio-print mx-auto w-full min-w-0 max-w-[70ch] px-6 py-12">
      {math ? (
        // eslint-disable-next-line @next/next/no-css-tags -- loaded only when a page has math
        <link rel="stylesheet" href="/katex/katex.min.css" precedence="default" />
      ) : null}
      <header className="folio-print-cover">
        <h1 id="print-title" className="font-serif text-5xl font-medium tracking-tight text-foreground">{siteConfig.name}</h1>
        <p className="mt-4 text-lg text-muted-foreground">{siteConfig.description}</p>
      </header>
      {/* "Folio Contents": pages inside can have a "Contents" list of their own. */}
      <nav aria-labelledby="print-title print-contents" className="folio-print-toc mt-12">
        <h2 id="print-contents" className="font-serif text-2xl font-medium text-foreground">
          {getMessages(i18n.defaultLanguage).contents}
        </h2>
        <ol className="mt-4 text-foreground">
          {pages.map((page) => (
            <li key={page.href}>
              <a href={`#${id(page.slug)}`} className="inline-flex min-h-11 items-center underline decoration-border underline-offset-[3px] print:min-h-0">
                {page.frontmatter.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      {rendered.map(({ page, content }) => (
        <section
          key={page.href}
          id={id(page.slug)}
          aria-label={label(page)}
          lang={page.frontmatter.lang}
          className="folio-print-page mt-16"
        >
          <div className="folio-prose">{content}</div>
        </section>
      ))}
    </main>
  );
}
