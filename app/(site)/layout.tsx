import { RootDocument, siteMetadata, siteViewport } from "@/components/root-document";
import { i18n } from "@/lib/i18n";

// The root layout for every page in the default language. Translated docs
// have their own root layout in app/[lang], so each page's <html lang> is
// right.
export const metadata = siteMetadata;
export const viewport = siteViewport;

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return <RootDocument lang={i18n.defaultLanguage}>{children}</RootDocument>;
}
