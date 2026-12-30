import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Source_Serif_4 } from "next/font/google";
import type { ReactNode } from "react";
import { AdsenseScript } from "@/components/ads/adsense-script";
import { Banner } from "@/components/banner";
import { I18nProvider } from "@/components/i18n-provider";
import { SearchProviderRoot } from "@/components/search/search-dialog";
import { SkipLink } from "@/components/skip-link";
import { ThemeProvider } from "@/components/theme-provider";
import { isPersonalized } from "@/lib/docs-gated";
import { docsBase, hasLanguageRoutes, textDirection } from "@/lib/i18n";
import { getMessages } from "@/lib/i18n/messages";
import { algoliaConfig } from "@/lib/search/algolia";
import { ogImageHref } from "@/lib/seo";
import { siteConfig } from "@/lib/site-config";
import { themeAttribute } from "@/lib/themes";
import "@/app/globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const sourceSerif = Source_Serif_4({
  variable: "--font-source-serif",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const siteMetadata: Metadata = {
  // Relative URLs in metadata (canonical, Open Graph images) resolve
  // against the site URL. Set NEXT_PUBLIC_SITE_URL where the site is built.
  metadataBase: new URL(siteConfig.url),
  title: {
    default: siteConfig.name,
    template: `%s · ${siteConfig.name}`,
  },
  description: siteConfig.description,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: siteConfig.name,
    title: siteConfig.name,
    description: siteConfig.description,
    url: "/",
    images: [{ url: ogImageHref("/"), alt: siteConfig.name }],
  },
  twitter: {
    card: "summary_large_image",
    title: siteConfig.name,
    description: siteConfig.description,
    images: [{ url: ogImageHref("/"), alt: siteConfig.name }],
  },
};

/** UAAG 1.8.4 / WCAG 1.4.4 — do not restrict zoom or text scaling. */
export const siteViewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

/**
 * `<html>` and `<body>` for a root layout, in `lang`: the language and
 * direction (WCAG 3.1.1), fonts, theme, search and interface text.
 */
export function RootDocument({ lang, children }: { lang: string; children: ReactNode }) {
  const dir = textDirection(lang);
  const messages = getMessages(lang);
  return (
    <html
      lang={lang}
      dir={dir}
      data-folio-theme={themeAttribute(siteConfig.theme)}
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${sourceSerif.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-background font-sans text-foreground">
        <AdsenseScript />
        <SkipLink label={messages.skipToContent} />
        <Banner banner={siteConfig.banner} label={messages.announcement} dismissLabel={messages.dismissAnnouncement} />
        <ThemeProvider>
          <I18nProvider value={{ lang, dir, docsHref: docsBase(lang), messages }}>
            <SearchProviderRoot
              indexUrl={hasLanguageRoutes() ? `/api/search-index/${lang}` : "/api/search"}
              personalized={isPersonalized(lang)}
              algolia={algoliaConfig()}
            >
              {children}
            </SearchProviderRoot>
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
