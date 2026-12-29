import { Suspense } from "react";
import { DocsLayout } from "@/app/_docs/docs-layout";
import { i18n } from "@/lib/i18n";

// Drafts and pages with `access` (see app/_docs/gated-page.tsx), in the docs
// frame. Every request renders here, so the frame waits for its URL too.
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense>
      <DocsLayout lang={i18n.defaultLanguage}>{children}</DocsLayout>
    </Suspense>
  );
}
