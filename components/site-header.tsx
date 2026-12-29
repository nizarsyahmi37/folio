import Link from "next/link";
import { ThemeToggle } from "@/components/docs/theme-toggle";
import { FolioLogo } from "@/components/folio-logo";
import { SearchButton } from "@/components/search/search-button";
import { SiteLinks } from "@/components/site-links";
import { buttonVariants } from "@/components/ui/button";
import { focusRing, touchTarget } from "@/lib/a11y";
import { siteConfig } from "@/lib/site-config";

/** Header for pages outside the docs: home, blog and changelog. */
export function SiteHeader() {
  return (
    <header className="border-b border-border">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-6">
        <FolioLogo />
        <nav aria-label="Primary" className="flex items-center gap-1">
          <Link href="/docs" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            Read
          </Link>
          <SiteLinks links={siteConfig.links} github={siteConfig.github} className="hidden sm:flex" />
          <SearchButton />
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}

/**
 * Footer for pages outside the docs. Lists the site links too, since the
 * header hides them on narrow screens.
 */
export function SiteFooter() {
  return (
    <footer className="border-t border-border py-8">
      <nav aria-label="Footer" className="mb-4">
        <ul className="flex flex-wrap justify-center gap-x-2 px-6">
          {[{ text: "Docs", url: "/docs" }, ...siteConfig.links].map((link) => {
            const external = /^https?:\/\//.test(link.url);
            const className = `inline-flex items-center rounded-md px-2 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline ${touchTarget} ${focusRing}`;
            return (
              <li key={link.url}>
                {external ? (
                  <a href={link.url} className={className}>
                    {link.text}
                  </a>
                ) : (
                  <Link href={link.url} className={className}>
                    {link.text}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
      <p className="text-center text-sm text-muted-foreground">
        {siteConfig.name} — write once, read beautifully.
      </p>
    </footer>
  );
}
