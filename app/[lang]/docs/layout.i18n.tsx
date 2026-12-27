import { DocsLayout } from "@/app/_docs/docs-layout";

export default async function Layout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  return <DocsLayout lang={lang}>{children}</DocsLayout>;
}
