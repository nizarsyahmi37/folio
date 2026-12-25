"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AskAi } from "@/components/docs/ask-ai";
import { DocsSidebar, type SidebarIcons } from "@/components/docs/docs-sidebar";
import { ThemeToggle } from "@/components/docs/theme-toggle";
import { FolioLogo } from "@/components/folio-logo";
import { SearchButton } from "@/components/search/search-button";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { focusRing } from "@/lib/a11y";
import type { NavItem } from "@/lib/docs";
import { rootHref, sidebarItems } from "@/lib/nav-tree";
import { cn } from "@/lib/utils";

export type DocsLayoutVariant = "notebook" | "docs";

/** Root sections as tabs in the header (notebook layout, large screens). */
function SectionTabs({ tree, icons }: { tree: NavItem[]; icons: SidebarIcons }) {
  const pathname = usePathname();
  const { roots, active } = sidebarItems(tree, pathname);
  if (roots.length === 0) return null;
  return (
    <nav aria-label="Sections" className="hidden h-full items-stretch gap-1 lg:flex">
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
}: {
  tree: NavItem[];
  icons: SidebarIcons;
  mobileLinks?: ReactNode;
}) {
  return (
    <Sheet>
      <SheetTrigger
        render={
          <Button variant="ghost" size="icon-sm" className="lg:hidden" aria-label="Open navigation">
            <Menu className="size-4" aria-hidden />
          </Button>
        }
      />
      <SheetContent side="left" className="w-72 gap-0 p-0">
        <SheetHeader className="border-b px-4 py-3 text-left">
          <SheetTitle className="font-serif font-medium">
            <Link href="/docs">Knowledge</Link>
          </SheetTitle>
        </SheetHeader>
        <DocsSidebar
          tree={tree}
          icons={icons}
          footer={
            mobileLinks ? (
              <div className="border-t border-sidebar-border pt-3">{mobileLinks}</div>
            ) : null
          }
        />
      </SheetContent>
    </Sheet>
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
  tree,
  icons = {},
  layout = "notebook",
  links,
  mobileLinks,
  askAi,
  children,
}: {
  tree: NavItem[];
  icons?: SidebarIcons;
  layout?: DocsLayoutVariant;
  /** Header links (rendered on the server). */
  links?: ReactNode;
  /** The same links for the mobile menu. */
  mobileLinks?: ReactNode;
  /** Shows the Ask AI button; the site's origin, for links in answers. */
  askAi?: { baseUrl: string };
  children: ReactNode;
}) {
  const ask = askAi ? <AskAi baseUrl={askAi.baseUrl} /> : null;
  const brand = (
    <>
      <FolioLogo />
      <span className="hidden text-muted-foreground sm:inline" aria-hidden>
        /
      </span>
      <Link
        href="/docs"
        className="hidden text-sm text-foreground transition-colors hover:underline sm:inline"
      >
        Knowledge
      </Link>
    </>
  );

  if (layout === "docs") {
    return (
      <div className="flex min-h-screen flex-1">
        <aside
          aria-label="Documentation"
          className="sticky top-0 hidden h-screen w-72 shrink-0 flex-col border-r border-border bg-sidebar lg:flex"
        >
          <div className="flex h-14 shrink-0 items-center gap-3 border-b border-sidebar-border px-4">
            {brand}
          </div>
          <div className="min-h-0 flex-1">
            <DocsSidebar
              tree={tree}
              icons={icons}
              header={<SearchButton className="w-full" />}
            />
          </div>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header
            aria-label="Site"
            className="sticky top-0 z-40 border-b border-border bg-background"
          >
            <div className="flex h-14 items-center gap-3 px-4 lg:px-6">
              <MobileMenu tree={tree} icons={icons} mobileLinks={mobileLinks} />
              <div className="flex items-center gap-3 lg:hidden">{brand}</div>
              <div className="ml-auto flex items-center gap-1">
                <SearchButton className="lg:hidden" />
                {ask}
                <div className="hidden md:block">{links}</div>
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
        aria-label="Site"
        className="sticky top-0 z-40 border-b border-border bg-background"
      >
        <div className="flex h-14 items-center gap-3 px-4 lg:px-6">
          <MobileMenu tree={tree} icons={icons} mobileLinks={mobileLinks} />
          {brand}
          <div className="ml-4 hidden h-full lg:flex">
            <SectionTabs tree={tree} icons={icons} />
          </div>
          <div className="ml-auto flex items-center gap-1">
            <SearchButton className="sm:w-56" />
            {ask}
            <div className="hidden md:block">{links}</div>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        <aside
          aria-label="Documentation"
          className="hidden w-64 shrink-0 border-r border-border bg-sidebar lg:block"
        >
          <div className="sticky top-14 h-[calc(100vh-3.5rem)]">
            {/* The header tabs list the sections on large screens. */}
            <DocsSidebar tree={tree} icons={icons} showRoots={false} />
          </div>
        </aside>

        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1">
          {children}
        </main>
      </div>
    </div>
  );
}
