import Link from "next/link";
import { notFound } from "next/navigation";
import { DocsBreadcrumb } from "@/components/docs/docs-breadcrumb";
import { DocsGraph } from "@/components/docs/docs-graph";
import { getDocs } from "@/lib/docs";
import { buildDocsGraph, type DocsGraph as Graph } from "@/lib/docs-graph";
import { docsBase, isMultilingual } from "@/lib/i18n";
import { createTranslator } from "@/lib/i18n/messages";
import { focusRing } from "@/lib/a11y";
import { pageMetadata } from "@/lib/seo";
import { siteConfig } from "@/lib/site-config";
import { cn } from "@/lib/utils";

// /docs/graph: every public docs page and the links between them. Built
// at build time like the docs; turn it off with `graph: false` in
// lib/site-config.ts.

const graphs = new Map<string, Graph>();

function docsGraph(lang: string): Graph {
  const cached = process.env.NODE_ENV === "production" ? graphs.get(lang) : undefined;
  if (cached) return cached;
  const pages = getDocs(lang).pages.map((doc) => ({
    href: doc.href,
    title: doc.frontmatter.title,
    content: doc.content,
    filePath: doc.filePath,
  }));
  const graph = buildDocsGraph(pages);
  graphs.set(lang, graph);
  return graph;
}

export function graphHref(lang: string): string {
  return `${docsBase(lang)}/graph`;
}

export function graphMetadata(lang: string) {
  if (!siteConfig.graph) return { title: "Not found" };
  const t = createTranslator(lang);
  return pageMetadata({
    title: t("graphTitle"),
    description: t("graphDescription"),
    href: graphHref(lang),
    lang: isMultilingual() ? lang : undefined,
  });
}

export function GraphPage({ lang }: { lang: string }) {
  if (!siteConfig.graph) notFound();
  const t = createTranslator(lang);
  const { nodes, edges, links } = docsGraph(lang);
  const linkedFrom = nodes.map(() => [] as number[]);
  links.forEach((targets, from) => targets.forEach((to) => linkedFrom[to].push(from)));
  const summary = t("graphSummary", {
    pages: t("pageCount", { count: nodes.length }),
    links: t("linkCount", { count: edges.length }),
  });
  const order = nodes.map((_, i) => i).sort((a, b) => nodes[a].title.localeCompare(nodes[b].title, lang));
  const linkClass = cn(focusRing, "text-foreground underline underline-offset-4 hover:decoration-2");

  const pageList = (indexes: number[]) => (
    <ul className="m-0 flex list-none flex-wrap gap-x-3 gap-y-1 p-0">
      {indexes.map((i) => (
        <li key={i}>
          <Link href={nodes[i].href} className={linkClass}>
            {nodes[i].title}
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-10 lg:px-10">
      <DocsBreadcrumb
        title={t("graphTitle")}
        crumbs={[]}
        home={{ title: t("docsTitle"), href: docsBase(lang) }}
        label={t("breadcrumb")}
      />
      <h1 id="doc-title" className="mt-6 font-serif text-4xl font-medium tracking-tight text-foreground">
        {t("graphTitle")}
      </h1>
      <p className="mt-3 max-w-[70ch] text-lg leading-relaxed text-foreground">{t("graphDescription")}</p>
      <p className="mt-2 text-sm text-muted-foreground">{summary}</p>

      <DocsGraph
        nodes={nodes}
        edges={edges}
        labels={{
          summary: `${summary}. ${t("graphListHint")}`,
          zoomIn: t("zoomIn"),
          zoomOut: t("zoomOut"),
          resetView: t("resetView"),
        }}
      />

      <details className="max-w-[70ch] rounded-md border border-border">
        <summary className={cn(focusRing, "min-h-11 cursor-pointer px-4 py-3 font-medium text-foreground")}>
          {t("graphList")}
        </summary>
        <ul className="m-0 list-none space-y-5 border-t border-border p-4">
          {order.map((i) => (
            <li key={nodes[i].href}>
              <Link href={nodes[i].href} className={cn(linkClass, "font-medium")}>
                {nodes[i].title}
              </Link>
              <dl className="mt-1 space-y-1 text-sm text-foreground">
                <div className="flex flex-wrap gap-x-2">
                  <dt className="text-muted-foreground">{t("graphLinksTo")}</dt>
                  <dd className="m-0">{links[i].length ? pageList(links[i]) : t("graphNone")}</dd>
                </div>
                <div className="flex flex-wrap gap-x-2">
                  <dt className="text-muted-foreground">{t("graphLinkedFrom")}</dt>
                  <dd className="m-0">{linkedFrom[i].length ? pageList(linkedFrom[i]) : t("graphNone")}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
