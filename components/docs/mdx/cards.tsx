import { ArrowUpRight, icons } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { focusRing } from "@/lib/a11y";
import { iconKey } from "@/lib/icons";
import { isExternalUrl } from "@/lib/site-config";
import { cn } from "@/lib/utils";

/** A grid of `<Card>`s: one column on phones, two from tablet width. */
export function Cards({ children }: { children: ReactNode }) {
  return <div className="not-prose my-8 grid gap-4 sm:grid-cols-2">{children}</div>;
}

/**
 * A card with a title and a short description. With `href`, the whole card
 * is one link (named by its title), with a visible focus ring. `icon` is a
 * Lucide icon name such as `book-open`.
 */
export function Card({
  title,
  href,
  icon,
  description,
  children,
}: {
  title: string;
  href?: string;
  icon?: string;
  description?: string;
  children?: ReactNode;
}) {
  const Icon = icon ? icons[iconKey(icon) as keyof typeof icons] : undefined;
  const external = href ? isExternalUrl(href) : false;
  const body = (
    <>
      {Icon ? (
        <span className="mb-3 inline-flex size-8 items-center justify-center rounded-md border border-border bg-background text-foreground">
          <Icon aria-hidden className="size-4" />
        </span>
      ) : null}
      <span className="flex items-center gap-1 font-medium text-foreground">
        {title}
        {external ? (
          <>
            <ArrowUpRight aria-hidden className="size-3.5" />
            <span className="sr-only"> (opens in new tab)</span>
          </>
        ) : null}
      </span>
      {description || children ? (
        <div className="mt-1 text-sm leading-relaxed text-foreground [&_p]:m-0">
          {description ?? children}
        </div>
      ) : null}
    </>
  );
  const className = "block h-full rounded-lg border border-border bg-muted/40 p-4";

  if (!href) return <div className={className}>{body}</div>;
  const linkClass = cn(className, focusRing, "rounded-lg transition-colors hover:border-foreground/40 hover:bg-muted");
  return external ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={linkClass}>
      {body}
    </a>
  ) : (
    <Link href={href} className={linkClass}>
      {body}
    </Link>
  );
}
