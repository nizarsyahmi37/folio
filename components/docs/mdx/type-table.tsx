import { literalProp } from "@/lib/mdx/literal";
import type { TypeTableEntry } from "@/lib/mdx/type-table";

export type { TypeTableEntry };

/**
 * A table of props or options:
 *
 * ```mdx
 * <TypeTable type={{ size: { type: '"sm" | "lg"', default: '"sm"', description: "…" } }} />
 * ```
 */
export function TypeTable({
  type,
  caption,
}: {
  type: Record<string, TypeTableEntry> | string;
  caption?: string;
}) {
  const rows = Object.entries(literalProp<Record<string, TypeTableEntry>>(type, {}));
  return (
    <div className="not-prose my-6 w-full overflow-x-auto rounded-lg border border-border">
      <table className="w-full border-collapse text-left text-sm">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead className="bg-muted">
          <tr>
            <th scope="col" className="px-4 py-2 font-semibold text-foreground">Prop</th>
            <th scope="col" className="px-4 py-2 font-semibold text-foreground">Type</th>
            <th scope="col" className="px-4 py-2 font-semibold text-foreground">Default</th>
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
                  <span className="ml-1 text-foreground">
                    <span aria-hidden>*</span>
                    <span className="sr-only"> (required)</span>
                  </span>
                ) : null}
                {entry.deprecated ? <span className="sr-only"> (deprecated)</span> : null}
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
                    <span className="sr-only">none</span>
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
