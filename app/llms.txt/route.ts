import { getDocs } from "@/lib/docs";
import { buildLlmsTxt, siteOrigin } from "@/lib/markdown/llms";
import { siteConfig } from "@/lib/site-config";

// An index of the docs for LLMs (https://llmstxt.org), built at build time.
export function GET() {
  const { tree, pages } = getDocs();
  const text = buildLlmsTxt(tree, pages, {
    name: siteConfig.name,
    description: siteConfig.description,
    baseUrl: siteOrigin(siteConfig.url),
  });
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

// Lets `output: "export"` write this route as a file.
export function generateStaticParams() {
  return [{}];
}
