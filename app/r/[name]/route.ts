import { siteOrigin } from "@/lib/markdown/llms";
import { buildRegistryIndex, buildRegistryItem, registryItemNames } from "@/lib/registry";
import { siteConfig } from "@/lib/site-config";

// Folio's components as a shadcn registry, written at build time:
// `npx shadcn add <site>/r/callout.json` installs one; /r/registry.json lists them.
export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const baseUrl = siteOrigin(siteConfig.url);
  if (name === "registry.json") return Response.json(buildRegistryIndex(baseUrl));
  const item = name.endsWith(".json") ? buildRegistryItem(name.slice(0, -".json".length), baseUrl) : undefined;
  if (!item) return new Response("Not found", { status: 404 });
  return Response.json(item);
}

export function generateStaticParams() {
  return ["registry", ...registryItemNames()].map((name) => ({ name: `${name}.json` }));
}
