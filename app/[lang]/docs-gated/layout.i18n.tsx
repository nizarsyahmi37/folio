import { Suspense } from "react";
import { DocsLayout } from "@/app/_docs/docs-layout";

// Translated drafts and pages with `access` (see app/(site)/docs-gated/layout.tsx).
async function Frame({ children, params }: { children: React.ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  return <DocsLayout lang={lang}>{children}</DocsLayout>;
}

export default function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ lang: string }> }) {
  return (
    <Suspense>
      <Frame params={params}>{children}</Frame>
    </Suspense>
  );
}
