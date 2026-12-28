import { literalProp } from "@/lib/mdx/literal";
import { cn } from "@/lib/utils";
import { MethodBadge } from "./method-badge";

export { MethodBadge };

export type EndpointLabels = { deprecated: string; channel: string };

/** Path with its `{parameters}` set apart. */
function Path({ path }: { path: string }) {
  return (
    <>
      {path.split(/(\{[^}]+\})/g).map((part, i) =>
        /^\{.+\}$/.test(part) ? (
          <span key={i} className="font-semibold">
            {part}
          </span>
        ) : (
          part
        )
      )}
    </>
  );
}

/**
 * The method and path of an operation (or the address of a channel), at
 * the top of API reference pages. `servers` is a JSON list of base URLs.
 */
export function APIEndpoint({
  method,
  path,
  servers,
  deprecated,
  labels = { deprecated: "Deprecated", channel: "Channel" },
}: {
  method: string;
  path: string;
  servers?: string;
  deprecated?: boolean;
  labels?: EndpointLabels;
}) {
  const list = literalProp<string[]>(servers, []);
  const channel = method.toLowerCase() === "channel";
  return (
    <div className="not-prose my-6 rounded-lg border border-border px-4 py-3">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <MethodBadge method={method} label={channel ? labels.channel : undefined} />
        <code className={cn("font-mono text-sm break-all text-foreground", deprecated && "line-through")}>
          <Path path={path} />
        </code>
        {deprecated ? <span className="text-sm font-medium text-foreground">{labels.deprecated}</span> : null}
      </p>
      {list.length ? (
        <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
          {list.map((server) => (
            <li key={server}>
              <code className="font-mono break-all">{server}</code>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
