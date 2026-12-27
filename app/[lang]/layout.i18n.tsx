import { notFound } from "next/navigation";
import { RootDocument, siteMetadata, siteViewport } from "@/components/root-document";
import { prefixedLanguages } from "@/lib/i18n";

// The root layout for translated docs: /fr/docs/… renders <html lang="fr">.
// Files named `*.i18n.tsx` are only built when lib/i18n.ts lists more than
// one language (see next.config.ts).
export const metadata = siteMetadata;
export const viewport = siteViewport;

export function generateStaticParams() {
  return prefixedLanguages().map((lang) => ({ lang }));
}

export default async function LanguageLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!prefixedLanguages().includes(lang)) notFound();
  return <RootDocument lang={lang}>{children}</RootDocument>;
}
