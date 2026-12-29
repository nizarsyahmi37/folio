import { permanentRedirect } from "next/navigation";
import { GraphPage, graphHref, graphMetadata } from "@/app/_docs/graph-page";
import { i18n, prefixedLanguages } from "@/lib/i18n";

// The graph of the docs in the default language (app/_docs/graph-page.tsx).
const lang = i18n.defaultLanguage;

export function generateMetadata() {
  return graphMetadata(lang);
}

export default function Page() {
  // Every language under a prefix (`hideLocale: "never"`): /en/docs/graph.
  if (prefixedLanguages().includes(lang)) permanentRedirect(graphHref(lang));
  return <GraphPage lang={lang} />;
}
