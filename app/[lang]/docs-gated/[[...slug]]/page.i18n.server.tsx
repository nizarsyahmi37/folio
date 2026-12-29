import { GatedDocPage, gatedMetadata } from "@/app/_docs/gated-page";

// Translated drafts and pages with `access` set (see app/(site)/docs-gated).
type Props = { params: Promise<{ lang: string; slug?: string[] }> };

export function generateMetadata({ params }: Props) {
  return gatedMetadata({ params });
}

export default function Page({ params }: Props) {
  return <GatedDocPage params={params} />;
}
