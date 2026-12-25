import {
  CircleAlert,
  Info,
  Lightbulb,
  MessageSquareWarning,
  OctagonAlert,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const CALLOUT_TYPES = ["info", "tip", "important", "warning", "danger"] as const;
export type CalloutType = (typeof CALLOUT_TYPES)[number];

/** Older and GitHub-style names for the same types. */
const ALIASES: Record<string, CalloutType> = {
  note: "info",
  warn: "warning",
  caution: "danger",
  error: "danger",
  success: "tip",
};

const STYLES: Record<CalloutType, { label: string; icon: LucideIcon; accent: string }> = {
  info: { label: "Note", icon: Info, accent: "border-l-callout-info text-callout-info" },
  tip: { label: "Tip", icon: Lightbulb, accent: "border-l-callout-tip text-callout-tip" },
  important: {
    label: "Important",
    icon: MessageSquareWarning,
    accent: "border-l-callout-important text-callout-important",
  },
  warning: { label: "Warning", icon: CircleAlert, accent: "border-l-callout-warning text-callout-warning" },
  danger: { label: "Caution", icon: OctagonAlert, accent: "border-l-callout-danger text-callout-danger" },
};

export function resolveCalloutType(type?: string): CalloutType {
  const key = type?.toLowerCase() ?? "info";
  if ((CALLOUT_TYPES as readonly string[]).includes(key)) return key as CalloutType;
  return ALIASES[key] ?? "info";
}

/**
 * A highlighted note. The type is shown by color, an icon and a label, so
 * it does not depend on color alone. The label ("Warning:") is read out to
 * screen readers before the title or text.
 */
export function Callout({
  title,
  type,
  children,
}: {
  title?: ReactNode;
  type?: string;
  children: ReactNode;
}) {
  const kind = resolveCalloutType(type);
  const { label, icon: Icon, accent } = STYLES[kind];

  return (
    <div
      role="note"
      data-callout={kind}
      className={cn(
        "not-prose my-8 flex gap-3 rounded-md border border-l-4 border-border bg-muted px-5 py-4 text-sm",
        accent
      )}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 flex-1 leading-relaxed text-foreground [&_p]:my-1">
        {title ? (
          <p className="mb-1.5 font-medium text-foreground">
            <span className="sr-only">{label}: </span>
            {title}
          </p>
        ) : (
          <span className="sr-only">{label}: </span>
        )}
        {children}
      </div>
    </div>
  );
}
