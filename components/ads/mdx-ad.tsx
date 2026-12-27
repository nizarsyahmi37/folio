"use client";

import type { AdPlacement } from "@/lib/ads-config";
import { getAdsenseSlot } from "@/lib/ads-config";
import { AdsenseUnit } from "@/components/ads/adsense-unit";

type MdxAdProps = {
  /** Use a named placement from env, or pass `slot` directly. */
  placement?: AdPlacement;
  slot?: string;
  labels?: { advertisement: string; sponsored: string };
};

/** In-article ad for MDX: `<Ad />` or `<Ad slot="1234567890" />`. */
export function MdxAd({
  placement = "docsArticle",
  slot: slotProp,
  labels = { advertisement: "Advertisement", sponsored: "Sponsored" },
}: MdxAdProps) {
  const slot = slotProp ?? getAdsenseSlot(placement);
  if (!slot) return null;

  return (
    <aside
      aria-label={labels.advertisement}
      className="my-10 not-prose rounded-md border border-border bg-muted p-4"
    >
      <p className="mb-3 text-center text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {labels.sponsored}
      </p>
      <AdsenseUnit slot={slot} />
    </aside>
  );
}
