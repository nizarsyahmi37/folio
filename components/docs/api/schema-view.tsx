import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { SchemaNode } from "@/lib/api/schema";
import { focusRing } from "@/lib/a11y";
import { literalProp } from "@/lib/mdx/literal";
import { cn } from "@/lib/utils";

export type SchemaLabels = {
  required: string;
  deprecated: string;
  readOnly: string;
  writeOnly: string;
  oneOf: string;
  circular: string;
  default: string;
  /** "3 properties" */
  properties: (count: number) => string;
};

const LABELS: SchemaLabels = {
  required: "required",
  deprecated: "deprecated",
  readOnly: "read-only",
  writeOnly: "write-only",
  oneOf: "One of",
  circular: "Refers back to a parent schema",
  default: "Default",
  properties: (count) => `${count} ${count === 1 ? "property" : "properties"}`,
};

function Description({ text }: { text: string }) {
  return (
    <div className="mt-1 max-w-prose text-sm leading-relaxed text-foreground [&_a]:underline [&_a]:underline-offset-2 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:font-mono [&_p+p]:mt-2">
      <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml>
        {text}
      </ReactMarkdown>
    </div>
  );
}

function Notes({ node, labels }: { node: SchemaNode; labels: SchemaLabels }) {
  const notes = [
    node.required && labels.required,
    node.deprecated && labels.deprecated,
    node.readOnly && labels.readOnly,
    node.writeOnly && labels.writeOnly,
  ].filter(Boolean) as string[];
  return notes.length ? <span className="text-xs font-medium text-foreground">{notes.join(", ")}</span> : null;
}

function Disclosure({ summary, children }: { summary: string; children: React.ReactNode }) {
  return (
    <details className="group mt-2 rounded-md border border-border">
      <summary
        className={cn(
          focusRing,
          "flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 text-sm text-foreground select-none [&::-webkit-details-marker]:hidden"
        )}
      >
        <span aria-hidden className="inline-block transition-transform group-open:rotate-90 rtl:-scale-x-100 rtl:group-open:scale-x-100 motion-reduce:transition-none">
          ›
        </span>
        {summary}
      </summary>
      <div className="border-t border-border px-3">{children}</div>
    </details>
  );
}

function Extras({ node, labels }: { node: SchemaNode; labels: SchemaLabels }) {
  if (!node.default && !node.constraints?.length) return null;
  return (
    <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
      {node.default ? (
        <span>
          {labels.default}: <code className="font-mono">{node.default}</code>
        </span>
      ) : null}
      {node.constraints?.map((c) => (
        <span key={c}>{c}</span>
      ))}
    </p>
  );
}

function Nested({ node, labels }: { node: SchemaNode; labels: SchemaLabels }) {
  return (
    <>
      {node.circular ? <p className="mt-1 text-xs text-muted-foreground">{labels.circular}</p> : null}
      {node.children?.length ? (
        <Disclosure summary={labels.properties(node.children.length)}>
          <Properties nodes={node.children} labels={labels} />
        </Disclosure>
      ) : null}
      {node.variants?.length ? (
        <div className="mt-2">
          <p className="text-xs font-medium text-foreground">{labels.oneOf}</p>
          {node.variants.map((variant, i) => (
            <Disclosure key={i} summary={variant.label}>
              {variant.node.children?.length ? (
                <Properties nodes={variant.node.children} labels={labels} />
              ) : (
                <p className="py-3 text-sm text-foreground">
                  <code className="font-mono">{variant.node.type}</code>
                </p>
              )}
            </Disclosure>
          ))}
        </div>
      ) : null}
    </>
  );
}

function Properties({ nodes, labels }: { nodes: SchemaNode[]; labels: SchemaLabels }) {
  return (
    <ul className="divide-y divide-border">
      {nodes.map((node, i) => (
        <li key={`${node.name}-${i}`} className="py-3">
          <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <code className={cn("font-mono text-sm font-semibold text-foreground", node.deprecated && "line-through")}>
              {node.name}
            </code>
            <code className="font-mono text-xs break-all text-muted-foreground">{node.type}</code>
            <Notes node={node} labels={labels} />
          </p>
          {node.description ? <Description text={node.description} /> : null}
          <Extras node={node} labels={labels} />
          <Nested node={node} labels={labels} />
        </li>
      ))}
    </ul>
  );
}

/**
 * A request or response schema as a list of properties; nested objects and
 * `oneOf` choices open on demand. `schema` is a `SchemaNode` as JSON (made
 * by the API page plugin).
 */
export function APISchema({ schema, labels = LABELS }: { schema: SchemaNode | string; labels?: SchemaLabels }) {
  const node = literalProp<SchemaNode>(schema, { type: "any" });
  return (
    <div className="not-prose my-6 rounded-lg border border-border px-4">
      {node.children?.length ? (
        <>
          {node.type !== "object" ? (
            <p className="pt-3 text-sm text-muted-foreground">
              <code className="font-mono">{node.type}</code>
            </p>
          ) : null}
          {node.description ? <div className="pt-3"><Description text={node.description} /></div> : null}
          <Properties nodes={node.children} labels={labels} />
        </>
      ) : (
        <div className="py-3">
          <p>
            <code className="font-mono text-sm text-foreground">{node.type}</code>
          </p>
          {node.description ? <Description text={node.description} /> : null}
          <Extras node={node} labels={labels} />
          <Nested node={node} labels={labels} />
        </div>
      )}
    </div>
  );
}
