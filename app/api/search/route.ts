import { getDocs } from "@/lib/docs";
import { buildSearchIndex } from "@/lib/search/build-index";

// Prerendered at build time: the handler reads no request data, so with
// Cache Components the JSON is generated once and served as a static file.
export async function GET() {
  return Response.json(buildSearchIndex(getDocs().pages));
}

// Lets `output: "export"` write this route as a file.
export function generateStaticParams() {
  return [{}];
}
