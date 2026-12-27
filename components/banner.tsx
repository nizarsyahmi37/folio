import { BannerDismiss } from "@/components/banner-dismiss";
import type { SiteBanner } from "@/lib/site-config";

export const bannerStorageKey = (id: string) => `folio:banner:${id}`;

/**
 * Runs before the page paints: hides a banner the reader dismissed, so it
 * never flashes in and the layout does not shift.
 */
function hideScript(id: string) {
  const key = JSON.stringify(bannerStorageKey(id));
  return `try{if(localStorage.getItem(${key})==="1")document.documentElement.setAttribute("data-banner-hidden","")}catch(e){}`;
}

/** Site-wide notice from `siteConfig.banner`. */
export function Banner({
  banner,
  label = "Announcement",
  dismissLabel,
}: {
  banner?: SiteBanner;
  label?: string;
  dismissLabel?: string;
}) {
  if (!banner) return null;
  return (
    <>
      {banner.dismissible ? (
        <script dangerouslySetInnerHTML={{ __html: hideScript(banner.id) }} />
      ) : null}
      <div
        role="region"
        aria-label={label}
        className="folio-banner relative flex print:hidden min-h-11 items-center justify-center border-b border-border bg-muted px-12 py-2 text-center text-sm text-foreground"
      >
        <p>
          {banner.text}
          {banner.link ? (
            <>
              {" "}
              <a
                href={banner.link.url}
                className="font-medium underline decoration-foreground underline-offset-[3px]"
              >
                {banner.link.text}
              </a>
            </>
          ) : null}
        </p>
        {banner.dismissible ? <BannerDismiss storageKey={bannerStorageKey(banner.id)} label={dismissLabel} /> : null}
      </div>
    </>
  );
}
