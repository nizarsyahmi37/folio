import { GatedDocPage, gatedMetadata } from "@/app/_docs/gated-page";

// /docs/… pages that are drafts or have `access` set; the proxy rewrites
// their URLs here. Rendered per request, never part of a static export.
type Props = { params: Promise<{ slug?: string[] }> };

export function generateMetadata({ params }: Props) {
  return gatedMetadata({ params });
}

export default function Page({ params }: Props) {
  return <GatedDocPage params={params} />;
}
