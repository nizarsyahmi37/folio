import { notFound, permanentRedirect, redirect } from "next/navigation";
import { Suspense } from "react";
import { Languages } from "lucide-react";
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
import {
  docSocialImage,
  getAllDocSlugs,
  getAlternates,
  getDocBySlug,
  getDocs,
  getGatedDoc,
  isFallback,
  type DocPage as Doc,
} from "@/lib/docs";
import { gatedHref } from "@/lib/docs-gated";
import { freshContent } from "@/lib/source/refresh";
import type { Loader } from "@/lib/source/loader";
import { docsBase, i18n, isMultilingual, languageNameIn, prefixedLanguages, textDirection } from "@/lib/i18n";
import { createTranslator } from "@/lib/i18n/messages";
import { markdownHref, siteOrigin } from "@/lib/markdown/llms";
import { compileDoc } from "@/lib/mdx/compile";
import { articleData, breadcrumbList, graph, jsonLd, pageMetadata } from "@/lib/seo";
import { siteConfig } from "@/lib/site-config";
import { cn } from "@/lib/utils";

/** The docs page shared by `/docs/…` and `/[lang]/docs/…`; each route passes its language. */
type Props = {
  lang: string;
  params: Promise<{ slug?: string[] }>;
  /** Served at `/docs/…`; with `hideLocale: "never"` these pages move to `/en/docs/…`. */
  unprefixed?: boolean;
};

export function docStaticParams(lang: string) {
  return getAllDocSlugs(lang);
}

export async function docMetadata({ lang, params }: Props) {
  await freshContent();
  const { slug } = await params;
  const doc = getDocBySlug(slug ?? [], lang);

  if (!doc) {
    return { title: "Not found" };
  }

  const { frontmatter } = doc;
  const fallback = isFallback(doc, lang);
  const languages = getAlternates(doc.slug);
  const metadata = pageMetadata({
    title: frontmatter.title,
    description: frontmatter.description,
    // An untranslated page points search engines at the original.
    href: fallback ? (getDocBySlug(doc.slug, doc.language)?.href ?? doc.href) : doc.href,
    type: "article",
    image: docSocialImage(doc, lang),
    keywords: frontmatter.keywords,
    draft: frontmatter.draft,
    modified: doc.lastModified,
    lang: isMultilingual() ? lang : undefined,
  });
  return {
    ...metadata,
    alternates: {
      ...metadata.alternates,
      ...(Object.keys(languages).length > 1 && {
        languages: { ...languages, ...(languages[i18n.defaultLanguage] && { "x-default": languages[i18n.defaultLanguage] }) },
      }),
      // <link rel="alternate" type="text/markdown">, for agents.
      types: { "text/markdown": markdownHref(doc.href) },
    },
  };
}

export function DocPage(props: Props) {
  return (
    <Suspense fallback={<DocPageSkeleton />}>
      <DocPageContent {...props} />
    </Suspense>
  );
}

async function DocPageContent({ lang, params, unprefixed }: Props) {
  await freshContent();
  const { slug } = await params;
  const doc = getDocBySlug(slug ?? [], lang);

  if (!doc) {
    // A draft or a page with `access`: the proxy serves those from
    // /docs-gated, which checks who is reading. This covers requests that
    // did not go through it.
    const gated = getGatedDoc(slug ?? [], lang);
    if (gated) redirect(gatedHref(gated.doc.href, lang));
    notFound();
  }
  // The proxy redirects first where there is one; this covers static hosts.
  if (unprefixed && prefixedLanguages().includes(lang)) permanentRedirect(doc.href);

  return <DocArticle doc={doc} lang={lang} docs={getDocs(lang)} />;
}

/**
 * A docs page: the article, its table of contents, the pager. `docs` is
 * the view it is shown in (public, or a signed-in reader's), for the
 * pager and breadcrumbs; `gated` pages have no Markdown copy to link to.
 */
export async function DocArticle({
  doc,
  lang,
  docs,
  gated = false,
  rendered,
}: {
  doc: Doc;
  lang: string;
  docs: Loader;
  gated?: boolean;
  /** The page already compiled (the editor's preview compiles its draft itself). */
  rendered?: Awaited<ReturnType<typeof compileDoc>>;
}) {
  const t = createTranslator(lang);
  // The language the text is written in: the page's own, or the default
  // language's when it is not translated yet.
  const contentLang = doc.language ?? lang;
  const fallback = isFallback(doc, lang);
  const { prev, next } = docs.getAdjacent(doc.slug);
  const crumbs = docs.getBreadcrumbs(doc.slug);
  const home = { title: t("docsTitle"), href: docsBase(lang) };
  const structuredData = graph(
    articleData({
      type: "TechArticle",
      title: doc.frontmatter.title,
      description: doc.frontmatter.description,
      href: doc.href,
      image: docSocialImage(doc, lang),
      modified: doc.lastModified,
      keywords: doc.frontmatter.keywords,
      lang: doc.frontmatter.lang ?? (isMultilingual() ? contentLang : undefined),
    }),
    breadcrumbList([home, ...crumbs, { title: doc.frontmatter.title, href: doc.href }])
  );
  const showDocAds = doc.frontmatter.ads !== false;
  const sidebarAd = showDocAds && hasAdsensePlacement("docsSidebar");
  const articleAd = showDocAds && hasAdsensePlacement("docsArticle");

  const { content, headings, math } = rendered ?? (await compileDoc(doc.content, doc.filePath, contentLang, docsBase(lang)));
  // `toc: false` hides the table of contents; `full: true` gives the article
  // the whole width (and drops the table of contents column).
  const showToc = doc.frontmatter.toc !== false && !doc.frontmatter.full;
  const full = doc.frontmatter.full === true;
  // `lang` in frontmatter marks a page written in another language.
  const textLang = doc.frontmatter.lang ?? (contentLang !== lang ? contentLang : undefined);
  // English shown on an Arabic page still reads left to right.
  const textDir = textLang && textDirection(textLang) !== textDirection(lang) ? textDirection(textLang) : undefined;

  return (
    <div
      className={cn(
        "mx-auto flex w-full gap-12 px-4 py-10 lg:px-10",
        full ? "max-w-none" : "max-w-7xl"
      )}
    >
      <article
        aria-labelledby="doc-title"
        className={cn("min-w-0 flex-1", full ? "max-w-none" : "max-w-[70ch]")}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <DocsBreadcrumb title={doc.frontmatter.title} crumbs={crumbs} home={home} label={t("breadcrumb")} />
          {siteConfig.pageActions && !gated ? (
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
        {fallback ? (
          <p
            role="note"
            className="mt-6 flex items-start gap-2 rounded-md border border-border bg-muted px-4 py-3 text-sm text-foreground"
          >
            <Languages aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t("notTranslated", {
              language: languageNameIn(lang, lang),
              original: languageNameIn(contentLang, lang),
            })}
          </p>
        ) : null}
        {showToc ? <DocsMobileToc headings={headings} /> : null}
        {/* React moves the stylesheet into <head>; only math pages load it. */}
        {math ? (
          // eslint-disable-next-line @next/next/no-css-tags -- loaded only on pages with math
          <link rel="stylesheet" href="/katex/katex.min.css" precedence="default" />
        ) : null}
        {doc.content.includes("twoslash") ? <TwoslashPopups /> : null}
        <div lang={textLang} dir={textDir} className={cn("folio-prose mt-8", full && "max-w-none")}>
          {content}
        </div>
        {articleAd ? (
          <AdSlot placement="docsArticle" className="mt-10 max-w-[70ch]" label={t("advertisement")} />
        ) : null}
        <DocFooter doc={doc} lang={lang} />
        <DocsPager prev={prev} next={next} labels={{ nav: t("pageNavigation"), previous: t("previous"), next: t("next") }} />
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
            {sidebarAd ? <AdSlot placement="docsSidebar" label={t("advertisement")} /> : null}
          </div>
        </aside>
      ) : null}
    </div>
  );
}
