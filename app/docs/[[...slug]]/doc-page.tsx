import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DocPageSkeleton } from "@/components/docs/doc-page-skeleton";
import { DocFooter } from "@/components/docs/doc-footer";
import { DocsBreadcrumb } from "@/components/docs/docs-breadcrumb";
import { DocsMobileToc } from "@/components/docs/docs-mobile-toc";
import { DocsPager } from "@/components/docs/docs-pager";
import { DocsToc } from "@/components/docs/docs-toc";
import { PageActions } from "@/components/docs/page-actions";
import { TwoslashPopups } from "@/components/docs/twoslash-popups";
import { AdSlot } from "@/components/ads/ad-slot";
import { hasAdsensePlacement } from "@/lib/ads-config";
import { getAdjacentDocs, getAllDocSlugs, getBreadcrumbs, getDocBySlug } from "@/lib/docs";
import { markdownHref, siteOrigin } from "@/lib/markdown/llms";
import { compileDoc } from "@/lib/mdx/compile";
import { articleData, breadcrumbList, graph, jsonLd, pageMetadata } from "@/lib/seo";
import { siteConfig } from "@/lib/site-config";
import { cn } from "@/lib/utils";

type PageProps = {
  params: Promise<{ slug?: string[] }>;
};

export async function generateStaticParams() {
  return getAllDocSlugs();
}

export async function generateMetadata({ params }: PageProps) {
  const { slug } = await params;
  const doc = getDocBySlug(slug ?? []);

  if (!doc) {
    return { title: "Not found" };
  }

  const { frontmatter } = doc;
  const metadata = pageMetadata({
    title: frontmatter.title,
    description: frontmatter.description,
    href: doc.href,
    type: "article",
    image: frontmatter.image,
    keywords: frontmatter.keywords,
    draft: frontmatter.draft,
    modified: doc.lastModified,
  });
  return {
    ...metadata,
    alternates: {
      ...metadata.alternates,
      // <link rel="alternate" type="text/markdown">, for agents.
      types: { "text/markdown": markdownHref(doc.href) },
    },
  };
}

export default function DocPage({ params }: PageProps) {
  return (
    <Suspense fallback={<DocPageSkeleton />}>
      <DocPageContent params={params} />
    </Suspense>
  );
}

async function DocPageContent({ params }: PageProps) {
  const { slug } = await params;
  const doc = getDocBySlug(slug ?? []);

  if (!doc) {
    notFound();
  }

  const { prev, next } = getAdjacentDocs(doc.slug);
  const crumbs = getBreadcrumbs(doc.slug);
  const structuredData = graph(
    articleData({
      type: "TechArticle",
      title: doc.frontmatter.title,
      description: doc.frontmatter.description,
      href: doc.href,
      image: doc.frontmatter.image,
      modified: doc.lastModified,
      keywords: doc.frontmatter.keywords,
      lang: doc.frontmatter.lang,
    }),
    breadcrumbList([
      { title: "Knowledge", href: "/docs" },
      ...crumbs,
      { title: doc.frontmatter.title, href: doc.href },
    ])
  );
  const showDocAds = doc.frontmatter.ads !== false;
  const sidebarAd = showDocAds && hasAdsensePlacement("docsSidebar");
  const articleAd = showDocAds && hasAdsensePlacement("docsArticle");

  const { content, headings, math } = await compileDoc(doc.content, doc.filePath);
  // `toc: false` hides the table of contents; `full: true` gives the article
  // the whole width (and drops the table of contents column).
  const showToc = doc.frontmatter.toc !== false && !doc.frontmatter.full;
  const full = doc.frontmatter.full === true;

  return (
    <div
      className={cn(
        "mx-auto flex w-full gap-12 px-4 py-10 lg:px-10",
        full ? "max-w-none" : "max-w-7xl"
      )}
    >
      <article
        aria-labelledby="doc-title"
        lang={doc.frontmatter.lang ?? undefined}
        className={cn("min-w-0 flex-1", full ? "max-w-none" : "max-w-[70ch]")}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <DocsBreadcrumb title={doc.frontmatter.title} crumbs={crumbs} />
          {siteConfig.pageActions ? (
            <PageActions
              markdownPath={markdownHref(doc.href)}
              markdownUrl={siteOrigin(siteConfig.url) + markdownHref(doc.href)}
            />
          ) : null}
        </div>
        <script
          type="application/ld+json"
          // JSON-LD for search engines; `jsonLd` escapes `<`.
          dangerouslySetInnerHTML={{ __html: jsonLd(structuredData) }}
        />
        {showToc ? <DocsMobileToc headings={headings} /> : null}
        {/* React moves the stylesheet into <head>; only math pages load it. */}
        {math ? (
          // eslint-disable-next-line @next/next/no-css-tags -- loaded only on pages with math
          <link rel="stylesheet" href="/katex/katex.min.css" precedence="default" />
        ) : null}
        {doc.content.includes("twoslash") ? <TwoslashPopups /> : null}
        <div className={cn("folio-prose mt-8", full && "max-w-none")}>{content}</div>
        {articleAd ? (
          <AdSlot placement="docsArticle" className="mt-10 max-w-[70ch]" />
        ) : null}
        <DocFooter doc={doc} />
        <DocsPager prev={prev} next={next} />
      </article>
      {showToc || sidebarAd ? (
        <aside
          className={
            sidebarAd
              ? "hidden w-56 shrink-0 xl:block xl:w-64"
              : "hidden w-56 shrink-0 xl:block"
          }
        >
          <div className="sticky top-24 space-y-8">
            {showToc ? <DocsToc headings={headings} /> : null}
            {sidebarAd ? <AdSlot placement="docsSidebar" /> : null}
          </div>
        </aside>
      ) : null}
    </div>
  );
}
