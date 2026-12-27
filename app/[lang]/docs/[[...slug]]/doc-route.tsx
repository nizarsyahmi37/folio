import { DocPage, docMetadata, docStaticParams } from "@/app/_docs/doc-page";

// The docs in another language, at /<lang>/docs (see app/_docs/doc-page.tsx).
// page.i18n.server.tsx and page.i18n.export.tsx re-export these.
type Params = Promise<{ lang: string; slug?: string[] }>;

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  return docStaticParams(params.lang);
}

export async function generateMetadata({ params }: { params: Params }) {
  const { lang } = await params;
  return docMetadata({ lang, params });
}

export default async function Page({ params }: { params: Params }) {
  const { lang } = await params;
  return <DocPage lang={lang} params={params} />;
}
