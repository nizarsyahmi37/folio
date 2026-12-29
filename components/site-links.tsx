import { ExternalLink } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { isExternalUrl, type SiteLink } from "@/lib/site-config";
import { cn } from "@/lib/utils";

export function GitHubIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("size-4", className)} fill="currentColor">
      <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.2 1.77 1.2 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.7 5.4-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
    </svg>
  );
}

/** Header links from `siteConfig.links`, plus the GitHub icon link. */
export function SiteLinks({
  links,
  github,
  icons = {},
  layout = "row",
  className,
  newTab = "(opens in a new tab)",
}: {
  links: SiteLink[];
  github?: string;
  icons?: Record<string, ReactNode>;
  /** `row` for the header, `column` for the mobile menu. */
  layout?: "row" | "column";
  className?: string;
  /** "(opens in a new tab)" in the page's language. */
  newTab?: string;
}) {
  if (links.length === 0 && !github) return null;
  const column = layout === "column";
  // Links styled as buttons, but links to assistive technology.
  const linkClass = buttonVariants({ variant: "ghost", size: "sm", className: cn(column && "w-full justify-start") });

  return (
    <ul className={cn(column ? "flex flex-col gap-0.5" : "flex items-center gap-1", className)}>
      {links.map((link) => {
        const external = link.external ?? isExternalUrl(link.url);
        const content = (
          <>
            {link.icon ? icons[link.icon] : null}
            {link.text}
            {external ? (
              <>
                <ExternalLink aria-hidden className="size-3.5" />
                <span className="sr-only"> {newTab}</span>
              </>
            ) : null}
          </>
        );
        return (
          <li key={link.url}>
            {external ? (
              <a href={link.url} target="_blank" rel="noopener noreferrer" className={linkClass}>
                {content}
              </a>
            ) : (
              <Link href={link.url} className={linkClass}>
                {content}
              </Link>
            )}
          </li>
        );
      })}
      {github ? (
        <li>
          <a
            href={github}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={column ? undefined : `GitHub ${newTab}`}
            className={buttonVariants({ variant: "ghost", size: column ? "sm" : "icon-sm", className: cn(column && "w-full justify-start") })}
          >
            <GitHubIcon />
            {column ? (
              <>
                GitHub
                <span className="sr-only"> {newTab}</span>
              </>
            ) : null}
          </a>
        </li>
      ) : null}
    </ul>
  );
}
