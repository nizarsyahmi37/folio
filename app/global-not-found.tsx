import type { Metadata } from "next";
import { NotFoundPage } from "@/components/not-found-page";
import { RootDocument } from "@/components/root-document";
import { i18n } from "@/lib/i18n";

// The 404 page for URLs no route matches. The site has a root layout per
// language (app/(site) and app/[lang]) rather than one at the top, so this
// page brings its own <html> (see next.config.ts `globalNotFound`).
export const metadata: Metadata = {
  title: "Page not found",
};

export default function GlobalNotFound() {
  return (
    <RootDocument lang={i18n.defaultLanguage}>
      <NotFoundPage />
    </RootDocument>
  );
}
