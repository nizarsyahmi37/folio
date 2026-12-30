"use client";

import { Accordion as AccordionPrimitive } from "@base-ui/react/accordion";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { focusRing } from "@/lib/a11y";
import { numberProp } from "@/lib/mdx/literal";
import { cn } from "@/lib/utils";

/**
 * A group of `<Accordion>` items. Only one is open at a time unless
 * `type="multiple"`. Linking to an item's `id`, or to anything inside a
 * closed item, opens it.
 */
export function Accordions({
  type = "single",
  defaultValue,
  children,
}: {
  type?: "single" | "multiple";
  /** Title or id of the item(s) open at first. */
  defaultValue?: string | string[];
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const multiple = type === "multiple";
  const [value, setValue] = useState<string[]>(
    defaultValue === undefined ? [] : Array.isArray(defaultValue) ? defaultValue : [defaultValue]
  );

  useEffect(() => {
    const open = () => {
      const hash = decodeURIComponent(window.location.hash.slice(1));
      const target = hash ? document.getElementById(hash) : null;
      const item = target?.closest<HTMLElement>("[data-folio-accordion]");
      const key = item?.dataset.folioAccordion;
      if (!key || !root.current?.contains(item)) return;
      setValue((current) =>
        current.includes(key) ? current : multiple ? [...current, key] : [key]
      );
      // Scroll once the panel is open and has its height.
      requestAnimationFrame(() => target?.scrollIntoView());
    };
    const frame = requestAnimationFrame(open);
    window.addEventListener("hashchange", open);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", open);
    };
  }, [multiple]);

  return (
    <AccordionPrimitive.Root
      ref={root}
      value={value}
      onValueChange={(next) => setValue(next as string[])}
      multiple={multiple}
      hiddenUntilFound
      className="not-prose my-6 divide-y divide-border rounded-lg border border-border"
    >
      {children}
    </AccordionPrimitive.Root>
  );
}

/**
 * One item of `<Accordions>`. The title is a heading (`level`; the MDX
 * pipeline sets it from the heading above, see remark-accordion-level.ts)
 * so it shows in the page outline for screen readers.
 */
export function Accordion({
  title,
  id,
  level,
  children,
}: {
  title: string;
  id?: string;
  level?: number | string;
  children: ReactNode;
}) {
  const key = id ?? title;
  const depth = Math.min(Math.max(numberProp(level, 3), 2), 6);
  const Heading = `h${depth}` as "h3";
  return (
    <AccordionPrimitive.Item value={key} data-folio-accordion={key} id={id} className="scroll-mt-28">
      <AccordionPrimitive.Header render={<Heading />} className="m-0">
        <AccordionPrimitive.Trigger
          className={cn(
            focusRing,
            "group flex min-h-11 w-full items-center justify-between gap-4 rounded-lg px-4 py-3 text-start font-medium text-foreground hover:bg-muted/60"
          )}
        >
          {title}
          <ChevronDown
            aria-hidden
            className="size-4 shrink-0 transition-transform group-data-[panel-open]:rotate-180 motion-reduce:transition-none"
          />
        </AccordionPrimitive.Trigger>
      </AccordionPrimitive.Header>
      <AccordionPrimitive.Panel className="folio-prose overflow-hidden px-4 pb-4 text-foreground [&>:first-child]:mt-0">
        {children}
      </AccordionPrimitive.Panel>
    </AccordionPrimitive.Item>
  );
}

