import { getDocs } from "@/lib/docs";
import { buildLlmsFull, readingOrder, siteOrigin } from "@/lib/markdown/llms";
import { siteConfig } from "@/lib/site-config";

// Every page as Markdown in one file, in sidebar order. Built at build time.
export async function GET() {
  const { flat, pages } = getDocs();
  const text = await buildLlmsFull(readingOrder(flat, pages), siteOrigin(siteConfig.url));
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

// Lets `output: "export"` write this route as a file.
export function generateStaticParams() {
  return [{}];
}
