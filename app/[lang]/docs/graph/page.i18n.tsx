import { notFound } from "next/navigation";
import { GraphPage, graphMetadata } from "@/app/_docs/graph-page";
import { prefixedLanguages } from "@/lib/i18n";

// The graph of the docs in another language, at /<lang>/docs/graph.
type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props) {
  const { lang } = await params;
  return graphMetadata(lang);
}

export default async function Page({ params }: Props) {
  const { lang } = await params;
  if (!prefixedLanguages().includes(lang)) notFound();
  return <GraphPage lang={lang} />;
}
