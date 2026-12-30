"use client";

import { ChevronRight, ExternalLink } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { useT } from "@/components/i18n-provider";
import { ScrollArea } from "@/components/ui/scroll-area";
import { focusRing, touchTarget, touchTargetRow } from "@/lib/a11y";
import { containsPath, rootHref, type SidebarFolder, type SidebarItem, sidebarItems } from "@/lib/nav-tree";
import { useLocalStorage } from "@/lib/use-local-storage";
import { cn } from "@/lib/utils";
import { MethodBadge } from "@/components/docs/api/method-badge";

export type SidebarIcons = Record<string, ReactNode>;

const OPEN_KEY = "folio:sidebar:open";

type Ctx = {
  pathname: string;
  icons: SidebarIcons;
  openState: Record<string, boolean>;
  setOpenState: (id: string, open: boolean) => void;
  t: ReturnType<typeof useT>;
};

function Icon({ name, icons }: { name?: string; icons: SidebarIcons }) {
  return name && icons[name] ? <>{icons[name]}</> : null;
}

function NavLink({
  href,
  title,
  active,
  icon,
  method,
}: {
  href: string;
  title: string;
  active: boolean;
  icon?: ReactNode;
  method?: string;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        touchTargetRow,
        "w-full gap-2 text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        active && "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
      )}
    >
      {icon}
      <span className="min-w-0 flex-1">{title}</span>
      {method && <MethodBadge method={method} className="py-0" />}
    </Link>
  );
}

function SidebarNode({ item, ctx }: { item: SidebarItem; ctx: Ctx }) {
  if (item.hidden) return null;

  if (item.type === "page") {
    return (
      <NavLink
        href={item.href}
        title={item.title}
        active={ctx.pathname === item.href}
        icon={<Icon name={item.icon} icons={ctx.icons} />}
        method={item.method}
      />
    );
  }

  if (item.type === "separator") {
    return item.title ? (
      <p className="mt-4 px-3 pb-1 text-sm font-medium text-muted-foreground">{item.title}</p>
    ) : (
      <hr className="my-2 border-sidebar-border" />
    );
  }

  if (item.type === "link") {
    const className = cn(
      touchTargetRow,
      "w-full justify-between gap-2 text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
    );
    return item.external ? (
      <a href={item.href} target="_blank" rel="noopener noreferrer" className={className}>
        {item.title}
        <ExternalLink aria-hidden className="size-3.5 shrink-0" />
        <span className="sr-only">{ctx.t("newTab")}</span>
      </a>
    ) : (
      <Link href={item.href} className={className}>
        {item.title}
      </Link>
    );
  }

  return <SidebarFolder item={item} ctx={ctx} />;
}

function SidebarFolder({ item, ctx }: { item: SidebarFolder; ctx: Ctx }) {
  const { pathname } = ctx;
  const isActive = containsPath(item, pathname);
  // A toggle during this page view wins; arriving on a page inside the
  // folder opens it; otherwise the remembered or default state applies.
  const [toggled, setToggled] = useState<{ path: string; open: boolean } | null>(null);
  const stored = ctx.openState[item.id];
  const open =
    toggled?.path === pathname
      ? toggled.open
      : isActive || (stored ?? item.defaultOpen === true);
  const panelId = `sidebar-section-${item.id.replace(/[^\w-]/g, "-")}`;

  return (
    <Collapsible
      open={open}
      onOpenChange={(next) => {
        setToggled({ path: pathname, open: next });
        ctx.setOpenState(item.id, next);
      }}
      className="group/collapsible"
    >
      <div className="flex items-center gap-0.5">
        {item.href ? (
          <Link
            href={item.href}
            aria-current={pathname === item.href ? "page" : undefined}
            className={cn(
              touchTargetRow,
              "min-w-0 flex-1 gap-2 font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              pathname === item.href && "bg-sidebar-accent text-sidebar-accent-foreground"
            )}
          >
            <Icon name={item.icon} icons={ctx.icons} />
            <span className="min-w-0 flex-1">{item.title}</span>
          </Link>
        ) : (
          <span
            className={cn(
              touchTargetRow,
              "min-w-0 flex-1 gap-2 font-medium text-muted-foreground"
            )}
          >
            <Icon name={item.icon} icons={ctx.icons} />
            {item.title}
          </span>
        )}
        <CollapsibleTrigger
          className={cn(
            touchTarget,
            "shrink-0 rounded-md text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
            focusRing
          )}
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={ctx.t(open ? "collapseSection" : "expandSection", { title: item.title })}
        >
          <ChevronRight
            aria-hidden
            className={cn("size-4 transition-transform", open ? "rotate-90" : "rtl:rotate-180")}
          />
        </CollapsibleTrigger>
      </div>
      <CollapsibleContent id={panelId} className="ms-2 border-s border-sidebar-border ps-2">
        <div className="flex flex-col gap-0.5 py-1">
          {item.children.map((child) => (
            <SidebarNode key={child.name} item={child} ctx={ctx} />
          ))}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

/** Links to each root section, for the top of the sidebar. */
export function RootSwitcher({
  roots,
  active,
  icons,
  className,
}: {
  roots: SidebarFolder[];
  active?: SidebarFolder;
  icons: SidebarIcons;
  className?: string;
}) {
  const t = useT();
  if (roots.length === 0) return null;
  return (
    <nav aria-label={t("sections")} className={cn("flex flex-col gap-0.5", className)}>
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
              touchTargetRow,
              "gap-2 rounded-md border border-transparent text-sidebar-foreground hover:bg-sidebar-accent",
              current && "border-sidebar-border bg-sidebar-accent font-medium text-sidebar-accent-foreground"
            )}
          >
            <Icon name={root.icon} icons={icons} />
            {root.title}
          </Link>
        );
      })}
    </nav>
  );
}

export function DocsSidebar({
  tree,
  icons = {},
  showRoots = true,
  header,
  footer,
}: {
  tree: SidebarItem[];
  icons?: SidebarIcons;
  /** Show the root-section links at the top (off when the header has tabs). */
  showRoots?: boolean;
  header?: ReactNode;
  footer?: ReactNode;
}) {
  const pathname = usePathname();
  const t = useT();
  const navRef = useRef<HTMLElement>(null);
  const [rawOpen, setRawOpen] = useLocalStorage(OPEN_KEY);
  const openState = useMemo<Record<string, boolean>>(() => {
    try {
      const parsed = rawOpen ? JSON.parse(rawOpen) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }, [rawOpen]);

  const ctx: Ctx = {
    pathname,
    icons,
    openState,
    setOpenState: (id, open) => setRawOpen(JSON.stringify({ ...openState, [id]: open })),
    t,
  };

  // Keep the current page in view when the list is long.
  useEffect(() => {
    const current = navRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    current?.scrollIntoView({ block: "nearest" });
  }, [pathname]);

  const { roots, active, items } = sidebarItems(tree, pathname);

  return (
    <ScrollArea className="h-full flex-1">
      <div className="flex flex-col gap-3 p-4">
        {header}
        {showRoots ? (
          <RootSwitcher roots={roots} active={active} icons={icons} className="border-b border-sidebar-border pb-3" />
        ) : null}
        <nav ref={navRef} aria-label={active ? active.title : t("documentation")} className="flex flex-col gap-1">
          {items.map((item) => (
            <SidebarNode key={item.name} item={item} ctx={ctx} />
          ))}
        </nav>
        {footer}
      </div>
    </ScrollArea>
  );
}
