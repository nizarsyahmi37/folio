import { literalProp } from "@/lib/mdx/literal";
import type { TypeTableEntry } from "@/lib/mdx/type-table-entry";

export type { TypeTableEntry };

/**
 * A table of props or options:
 *
 * ```mdx
 * <TypeTable type={{ size: { type: '"sm" | "lg"', default: '"sm"', description: "…" } }} />
 * ```
 */
const LABELS = {
  prop: "Prop",
  type: "Type",
  default: "Default",
  required: "(required)",
  deprecated: "(deprecated)",
  none: "none",
};

export function TypeTable({
  type,
  caption,
  labels = LABELS,
}: {
  type: Record<string, TypeTableEntry> | string;
  caption?: string;
  /** Column headers and notes in the page's language. */
  labels?: typeof LABELS;
}) {
  const rows = Object.entries(literalProp<Record<string, TypeTableEntry>>(type, {}));
  return (
    <div className="not-prose my-6 w-full overflow-x-auto rounded-lg border border-border">
      <table className="w-full border-collapse text-start text-sm">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead className="bg-muted">
          <tr>
            <th scope="col" className="px-4 py-2 font-semibold text-foreground">{labels.prop}</th>
            <th scope="col" className="px-4 py-2 font-semibold text-foreground">{labels.type}</th>
            <th scope="col" className="px-4 py-2 font-semibold text-foreground">{labels.default}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, entry]) => (
            <tr key={name} className="border-t border-border align-top">
              <th scope="row" className="px-4 py-3 font-normal">
                <code className={entry.deprecated ? "font-mono text-foreground line-through" : "font-mono text-foreground"}>
                  {name}
                </code>
                {entry.required ? (
                  <span className="ms-1 text-foreground">
                    <span aria-hidden>*</span>
                    <span className="sr-only"> {labels.required}</span>
                  </span>
                ) : null}
                {entry.deprecated ? <span className="sr-only"> {labels.deprecated}</span> : null}
                {entry.description ? (
                  <p className="mt-1.5 max-w-prose font-sans leading-relaxed text-foreground">{entry.description}</p>
                ) : null}
              </th>
              <td className="px-4 py-3">
                <code className="font-mono break-words text-foreground">{entry.type}</code>
              </td>
              <td className="px-4 py-3">
                {entry.default !== undefined ? (
                  <code className="font-mono text-foreground">{entry.default}</code>
                ) : (
                  <span className="text-foreground">
                    <span aria-hidden>—</span>
                    <span className="sr-only">{labels.none}</span>
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
