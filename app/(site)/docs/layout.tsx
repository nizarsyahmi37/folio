import { DocsLayout } from "@/app/_docs/docs-layout";
import { i18n } from "@/lib/i18n";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <DocsLayout lang={i18n.defaultLanguage}>{children}</DocsLayout>;
}
