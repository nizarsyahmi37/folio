import { DocPage, docMetadata, docStaticParams } from "@/app/_docs/doc-page";
import { i18n } from "@/lib/i18n";

// The docs in the default language, at /docs (see app/_docs/doc-page.tsx).
// page.server.tsx and page.export.tsx re-export these.
const lang = i18n.defaultLanguage;

type Props = { params: Promise<{ slug?: string[] }> };

export function generateStaticParams() {
  return docStaticParams(lang);
}

export function generateMetadata({ params }: Props) {
  return docMetadata({ lang, params });
}

export default function Page({ params }: Props) {
  return <DocPage lang={lang} params={params} unprefixed />;
}
