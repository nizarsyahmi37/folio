import Link from "next/link";
import { Fragment } from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import type { Breadcrumb as Crumb } from "@/lib/source/loader";

/**
 * Knowledge › folder › … › page, with folder titles from the sidebar tree.
 * Folders without an index page are shown as plain text.
 */
export function DocsBreadcrumb({
  title,
  crumbs,
  home = { title: "Knowledge", href: "/docs" },
  label = "Breadcrumb",
}: {
  title: string;
  crumbs: Crumb[];
  /** The docs home, in the page's language. */
  home?: { title: string; href: string };
  label?: string;
}) {
  return (
    <Breadcrumb aria-label={label}>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink render={<Link href={home.href} />}>{home.title}</BreadcrumbLink>
        </BreadcrumbItem>
        {crumbs.map((crumb, i) => (
          <Fragment key={`${crumb.title}-${i}`}>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              {crumb.href ? (
                <BreadcrumbLink render={<Link href={crumb.href} />}>{crumb.title}</BreadcrumbLink>
              ) : (
                <span className="text-muted-foreground">{crumb.title}</span>
              )}
            </BreadcrumbItem>
          </Fragment>
        ))}
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbPage>{title}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
