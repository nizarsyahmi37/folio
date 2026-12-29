import { draftMode } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { DocPageSkeleton } from "@/components/docs/doc-page-skeleton";
import { getAuthProvider, getViewer } from "@/lib/auth";
import { getDocBySlug, getDocsFor, getGatedDoc } from "@/lib/docs";
import { i18n } from "@/lib/i18n";
import { canRead } from "@/lib/source/access";
import { freshContent } from "@/lib/source/refresh";
import { DocArticle } from "./doc-page";

// Drafts and pages with `access` set, rendered per request. The proxy
// rewrites their /docs URLs here (lib/docs-gated.ts); nothing here is part
// of the static site.

/** `lang` in `params` for the translated route; the default language otherwise. */
type Props = { params: Promise<{ lang?: string; slug?: string[] }> };

/** Who may see the page now, or why not. */
async function resolve({ params }: Props) {
  await freshContent();
  const { slug = [], lang = i18n.defaultLanguage } = await params;
  const gated = getGatedDoc(slug, lang);
  if (!gated) {
    // Public now: its own URL.
    const doc = getDocBySlug(slug, lang);
    return doc ? ({ kind: "public", href: doc.href } as const) : ({ kind: "missing" } as const);
  }
  const { isEnabled: drafts } = await draftMode();
  if (gated.draft && !drafts) return { kind: "missing" } as const;
  const viewer = await getViewer();
  if (!canRead(gated.access, viewer)) {
    const provider = getAuthProvider();
    return !viewer && provider
      ? ({ kind: "sign-in", href: provider.signInHref(gated.doc.href) } as const)
      : ({ kind: "missing" } as const);
  }
  return { kind: "allowed", lang, doc: gated.doc, docs: getDocsFor(viewer, lang, drafts || undefined) } as const;
}

export async function gatedMetadata(props: Props) {
  const result = await resolve(props);
  // Never indexed; the title only for readers who may see the page.
  const robots = { index: false, follow: false };
  if (result.kind !== "allowed") return { title: "Sign in", robots };
  return { title: result.doc.frontmatter.title, description: result.doc.frontmatter.description, robots };
}

async function GatedContent(props: Props) {
  const result = await resolve(props);
  if (result.kind === "public") redirect(result.href);
  if (result.kind === "sign-in") redirect(result.href);
  if (result.kind === "missing") notFound();
  return <DocArticle doc={result.doc} lang={result.lang} docs={result.docs} gated />;
}

export function GatedDocPage(props: Props) {
  return (
    <Suspense fallback={<DocPageSkeleton />}>
      <GatedContent {...props} />
    </Suspense>
  );
}
