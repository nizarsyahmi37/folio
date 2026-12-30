"use client";

import { Menu, Waypoints } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { AskAi } from "@/components/docs/ask-ai";
import { DocsSidebar, type SidebarIcons } from "@/components/docs/docs-sidebar";
import { LanguageSwitcher, type SwitcherLanguage } from "@/components/docs/language-switcher";
import { ThemeToggle } from "@/components/docs/theme-toggle";
import { FolioLogo } from "@/components/folio-logo";
import { useI18n, useT } from "@/components/i18n-provider";
import { useFullTree, useViewerTree } from "@/components/docs/viewer";
import { SearchButton } from "@/components/search/search-button";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { focusRing, touchTargetRow } from "@/lib/a11y";
import type { NavItem } from "@/lib/docs";
import { rootHref, sidebarItems } from "@/lib/nav-tree";
import { cn } from "@/lib/utils";

export type DocsLayoutVariant = "notebook" | "docs";

/** Root sections as tabs in the header (notebook layout, large screens). */
function SectionTabs({ tree, icons }: { tree: NavItem[]; icons: SidebarIcons }) {
  const pathname = usePathname();
  const t = useT();
  const { roots, active } = sidebarItems(tree, pathname);
  if (roots.length === 0) return null;
  return (
    <nav aria-label={t("sections")} className="hidden h-full items-stretch gap-1 lg:flex">
      {roots.map((root) => {
        const href = rootHref(root);
        if (!href) return null;
        const current = root === active;
        return (
          <Link
            key={root.id}
            href={href}
            aria-current={current ? "true" : undefined}
            className={cn(
              focusRing,
              "inline-flex items-center gap-2 border-b-2 border-transparent px-3 text-sm text-muted-foreground transition-colors hover:text-foreground",
              current && "border-foreground font-medium text-foreground"
            )}
          >
            {root.icon ? icons[root.icon] : null}
            {root.title}
          </Link>
        );
      })}
    </nav>
  );
}

function MobileMenu({
  tree,
  icons,
  mobileLinks,
  graphLink,
}: {
  tree: NavItem[];
  icons: SidebarIcons;
  mobileLinks?: ReactNode;
  graphLink?: ReactNode;
}) {
  const { dir, docsHref } = useI18n();
  const t = useT();
  const pathname = usePathname();
  // Open for the page it was opened on: following a link closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  return (
    <Sheet open={openOn === pathname} onOpenChange={(open) => setOpenOn(open ? pathname : null)}>
      <SheetTrigger
        render={
          <Button variant="ghost" size="icon-sm" className="lg:hidden" aria-label={t("openNavigation")}>
            <Menu className="size-4" aria-hidden />
          </Button>
        }
      />
      <SheetContent side={dir === "rtl" ? "right" : "left"} closeLabel={t("close")} className="w-72 gap-0 p-0">
        <SheetHeader className="border-b px-4 py-3 text-start">
          <SheetTitle className="font-serif font-medium">
            <Link href={docsHref}>{t("docsTitle")}</Link>
          </SheetTitle>
        </SheetHeader>
        <DocsSidebar
          tree={tree}
          icons={icons}
          footer={
            <>
              {graphLink}
              {mobileLinks ? <div className="border-t border-sidebar-border pt-3">{mobileLinks}</div> : null}
            </>
          }
        />
      </SheetContent>
    </Sheet>
  );
}

/** The sidebar's link to the graph of the docs (/docs/graph). */
function GraphLink({ href }: { href: string }) {
  const pathname = usePathname();
  const t = useT();
  const current = pathname === href;
  return (
    <div className="border-t border-sidebar-border pt-3">
      <Link
        href={href}
        aria-current={current ? "page" : undefined}
        className={cn(
          touchTargetRow,
          "w-full gap-2 text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
          current && "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
        )}
      >
        <Waypoints aria-hidden className="size-4 shrink-0" />
        {t("graphOpen")}
      </Link>
    </div>
  );
}

/**
 * The docs frame: header, sidebar and main column.
 *
 * - `notebook`: header across the top, sidebar below it; root sections
 *   become header tabs.
 * - `docs`: full-height sidebar holding the logo and search; the header
 *   sits over the content only.
 */
export function DocsShell({
  tree: sentTree,
  navUrl,
  icons = {},
  layout = "notebook",
  links,
  mobileLinks,
  askAi,
  languages = [],
  personalized = false,
  graphHref,
  children,
}: {
  tree: NavItem[];
  /** Where the whole sidebar is, when `tree` holds only its top levels. */
  navUrl?: string;
  icons?: SidebarIcons;
  layout?: DocsLayoutVariant;
  /** Header links (rendered on the server). */
  links?: ReactNode;
  /** The same links for the mobile menu. */
  mobileLinks?: ReactNode;
  /** Shows the Ask AI button; the site's origin, for links in answers. */
  askAi?: { baseUrl: string };
  /** Languages for the language switcher; hidden with fewer than two. */
  languages?: SwitcherLanguage[];
  /** Some pages are not public: the reader's own sidebar replaces the public one once loaded. */
  personalized?: boolean;
  /** Where the graph of the docs is; no sidebar link without it. */
  graphHref?: string;
  children: ReactNode;
}) {
  const { docsHref, lang } = useI18n();
  const publicTree = useFullTree(sentTree, navUrl);
  const tree = useViewerTree(publicTree, lang, personalized);
  const t = useT();
  const ask = askAi ? <AskAi baseUrl={askAi.baseUrl} /> : null;
  const graphLink = graphHref ? <GraphLink href={graphHref} /> : null;
  const switcher = <LanguageSwitcher languages={languages} />;
  const brand = (
    <>
      <FolioLogo />
      <span className="hidden text-muted-foreground sm:inline" aria-hidden>
        /
      </span>
      <Link
        href={docsHref}
        className="hidden min-h-11 items-center text-sm text-foreground transition-colors hover:underline sm:inline-flex"
      >
        {t("docsTitle")}
      </Link>
    </>
  );

  if (layout === "docs") {
    return (
      <div className="flex min-h-screen flex-1">
        <aside
          aria-label={t("documentation")}
          className="sticky top-0 hidden h-screen w-72 shrink-0 flex-col border-e border-border bg-sidebar lg:flex"
        >
          <div className="flex h-14 shrink-0 items-center gap-3 border-b border-sidebar-border px-4">
            {brand}
          </div>
          <div className="min-h-0 flex-1">
            <DocsSidebar
              tree={tree}
              icons={icons}
              header={<SearchButton className="w-full" />}
              footer={graphLink}
            />
          </div>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header
            aria-label={t("siteHeader")}
            className="sticky top-0 z-40 border-b border-border bg-background"
          >
            <div className="flex h-14 items-center gap-3 px-4 lg:px-6">
              <MobileMenu tree={tree} icons={icons} mobileLinks={mobileLinks} graphLink={graphLink} />
              <div className="flex items-center gap-3 lg:hidden">{brand}</div>
              <div className="ms-auto flex items-center gap-1">
                <SearchButton className="lg:hidden" />
                {ask}
                <div className="hidden md:block">{links}</div>
                {switcher}
                <ThemeToggle />
              </div>
            </div>
          </header>
          <main id="main-content" tabIndex={-1} className="min-w-0 flex-1">
            {children}
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-1 flex-col">
      <header
        aria-label={t("siteHeader")}
        className="sticky top-0 z-40 border-b border-border bg-background"
      >
        <div className="flex h-14 items-center gap-3 px-4 lg:px-6">
          <MobileMenu tree={tree} icons={icons} mobileLinks={mobileLinks} graphLink={graphLink} />
          {brand}
          <div className="ms-4 hidden h-full lg:flex">
            <SectionTabs tree={tree} icons={icons} />
          </div>
          <div className="ms-auto flex items-center gap-1">
            <SearchButton className="sm:w-56" />
            {ask}
            <div className="hidden md:block">{links}</div>
            {switcher}
            <ThemeToggle />
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        <aside
          aria-label={t("documentation")}
          className="hidden w-64 shrink-0 border-e border-border bg-sidebar lg:block"
        >
          <div className="sticky top-14 h-[calc(100vh-3.5rem)]">
            {/* The header tabs list the sections on large screens. */}
            <DocsSidebar tree={tree} icons={icons} showRoots={false} footer={graphLink} />
          </div>
        </aside>

        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1">
          {children}
        </main>
      </div>
    </div>
  );
}
