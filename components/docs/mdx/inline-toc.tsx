import type { DocHeading } from "@/lib/mdx/remark-headings";
import { cn } from "@/lib/utils";

/**
 * `<InlineTOC />` in MDX: the page's table of contents inside the article.
 * `items` is filled in by the MDX pipeline.
 */
export function InlineTOC({
  items,
  title = "On this page",
}: {
  items?: string;
  title?: string;
}) {
  let headings: DocHeading[] = [];
  try {
    headings = items ? (JSON.parse(items) as DocHeading[]) : [];
  } catch {
    headings = [];
  }
  if (headings.length === 0) return null;

  return (
    <nav
      aria-label={title}
      className="not-prose my-8 rounded-lg border border-border px-5 py-4"
    >
      <p className="font-medium text-foreground">{title}</p>
      <ul className="mt-2 space-y-1 text-sm">
        {headings.map((heading) => (
          <li key={heading.id} className={cn(heading.depth === 3 && "pl-4")}>
            <a
              href={`#${heading.id}`}
              className="inline-flex min-h-11 items-center text-foreground underline decoration-border underline-offset-[3px] hover:decoration-foreground"
            >
              {heading.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
