import { cn } from "@/lib/utils";

/** Edge colours per method. The method name says it; the colour only helps scanning (1.4.1). */
const EDGE: Record<string, string> = {
  get: "border-s-callout-info",
  post: "border-s-callout-tip",
  put: "border-s-callout-warning",
  patch: "border-s-callout-warning",
  delete: "border-s-callout-danger",
  channel: "border-s-callout-important",
};

/** `GET`, `POST`, … as a small label; also used in the sidebar. */
export function MethodBadge({ method, label, className }: { method: string; label?: string; className?: string }) {
  const key = method.toLowerCase();
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-md border border-s-4 border-border bg-muted px-1.5 py-0.5 font-mono text-xs font-semibold text-foreground uppercase",
        EDGE[key] ?? "border-s-border",
        className
      )}
    >
      {label ?? key.toUpperCase()}
    </span>
  );
}
