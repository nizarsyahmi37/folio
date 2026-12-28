"use client";

import { useId, useMemo, useState } from "react";
import { useT } from "@/components/i18n-provider";
import { focusRing } from "@/lib/a11y";
import { literalProp } from "@/lib/mdx/literal";
import { cn } from "@/lib/utils";

type Param = { name: string; in: "path" | "query" | "header" | "cookie"; required: boolean; type: string; example?: string };
type Scheme = { key: string; type: string; scheme?: string; name?: string; in?: string };

type Result =
  | { kind: "ok"; status: number; statusText: string; headers: [string, string][]; body: string; ms: number; truncated?: boolean }
  | { kind: "error"; message: string };

/** The site's proxy for requests to other hosts (app/api/proxy). */
const PROXY = "/api/proxy";

const input = cn(
  focusRing,
  "min-h-11 w-full rounded-md border border-input bg-background px-3 font-mono text-sm text-foreground"
);

function pretty(body: string): string {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}

/**
 * "Try it": fills in an operation's parameters, credentials and body and
 * sends the request, through this site's server when the API lives
 * elsewhere. Credentials stay in the page; nothing is stored.
 */
export function APIPlayground(props: {
  method: string;
  path: string;
  servers?: string;
  parameters?: string;
  body?: string;
  contentType?: string;
  security?: string;
}) {
  const t = useT();
  const id = useId();
  const servers = useMemo(() => literalProp<string[]>(props.servers, []), [props.servers]);
  const params = useMemo(() => literalProp<Param[]>(props.parameters, []), [props.parameters]);
  const schemes = useMemo(() => literalProp<Scheme[]>(props.security, []), [props.security]);
  const [server, setServer] = useState(servers[0] ?? "");
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(params.map((p) => [`${p.in}:${p.name}`, p.required ? (p.example ?? "") : ""]))
  );
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [body, setBody] = useState(props.body ?? "");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const method = props.method.toUpperCase();

  const build = () => {
    let route = props.path;
    const query = new URLSearchParams();
    const headers: [string, string][] = [];
    const cookies: string[] = [];
    for (const p of params) {
      const value = values[`${p.in}:${p.name}`] ?? "";
      if (p.in === "path") route = route.replaceAll(`{${p.name}}`, encodeURIComponent(value));
      else if (!value) continue;
      else if (p.in === "query") query.append(p.name, value);
      else if (p.in === "header") headers.push([p.name, value]);
      else cookies.push(`${p.name}=${encodeURIComponent(value)}`);
    }
    for (const s of schemes) {
      const secret = secrets[s.key];
      if (!secret) continue;
      if (s.type === "http" && s.scheme === "basic") headers.push(["Authorization", `Basic ${btoa(secret)}`]);
      else if (s.type === "apiKey" && s.in === "query" && s.name) query.append(s.name, secret);
      else if (s.type === "apiKey" && s.in === "cookie" && s.name) cookies.push(`${s.name}=${encodeURIComponent(secret)}`);
      else if (s.type === "apiKey" && s.name) headers.push([s.name, secret]);
      else headers.push(["Authorization", `Bearer ${secret}`]);
    }
    if (cookies.length) headers.push(["Cookie", cookies.join("; ")]);
    if (props.contentType && body) headers.push(["Content-Type", props.contentType]);
    const qs = query.toString();
    return { url: `${server}${route}${qs ? `?${qs}` : ""}`, headers };
  };

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setResult(null);
    const { url, headers } = build();
    const started = performance.now();
    try {
      const target = new URL(url, window.location.href);
      const withBody = !["GET", "HEAD"].includes(method) && body ? body : undefined;
      if (target.origin === window.location.origin) {
        // The API is part of this site: no proxy needed.
        const response = await fetch(target, { method, headers, body: withBody });
        const text = await response.text();
        setResult({
          kind: "ok",
          status: response.status,
          statusText: response.statusText,
          headers: [...response.headers.entries()],
          body: text,
          ms: Math.round(performance.now() - started),
        });
      } else {
        const response = await fetch(PROXY, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: target.href, method, headers, body: withBody }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? `HTTP ${response.status}`);
        setResult({ kind: "ok", ...data, ms: Math.round(performance.now() - started) });
      }
    } catch (error) {
      setResult({ kind: "error", message: (error as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const groups = (["path", "query", "header", "cookie"] as const)
    .map((location) => ({ location, list: params.filter((p) => p.in === location) }))
    .filter((g) => g.list.length);
  const groupTitle = { path: t("apiPathParameters"), query: t("apiQueryParameters"), header: t("apiHeaders"), cookie: t("apiCookies") };

  return (
    <details className="not-prose group my-6 rounded-lg border border-border">
      <summary
        className={cn(
          focusRing,
          "flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 text-sm font-medium text-foreground select-none [&::-webkit-details-marker]:hidden"
        )}
      >
        <span aria-hidden className="inline-block transition-transform group-open:rotate-90 rtl:-scale-x-100 rtl:group-open:scale-x-100 motion-reduce:transition-none">
          ›
        </span>
        {t("apiTryIt")}
      </summary>
      <form onSubmit={send} className="space-y-5 border-t border-border px-4 py-4">
        {servers.length > 1 ? (
          <div>
            <label htmlFor={`${id}-server`} className="mb-1 block text-sm font-medium text-foreground">
              {t("apiServer")}
            </label>
            <select id={`${id}-server`} className={input} value={server} onChange={(e) => setServer(e.target.value)}>
              {servers.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {schemes.length ? (
          <fieldset className="space-y-3">
            <legend className="mb-1 text-sm font-semibold text-foreground">{t("apiAuthorization")}</legend>
            {schemes.map((s) => {
              const fieldId = `${id}-auth-${s.key}`;
              const label =
                s.type === "apiKey" ? (s.name ?? s.key) : s.type === "http" && s.scheme === "basic" ? t("apiBasicCredentials") : t("apiBearerToken");
              return (
                <div key={s.key}>
                  <label htmlFor={fieldId} className="mb-1 block text-sm text-foreground">
                    {label}
                  </label>
                  <input
                    id={fieldId}
                    className={input}
                    type="password"
                    autoComplete="off"
                    spellCheck={false}
                    placeholder={s.type === "http" && s.scheme === "basic" ? "user:password" : undefined}
                    value={secrets[s.key] ?? ""}
                    onChange={(e) => setSecrets((v) => ({ ...v, [s.key]: e.target.value }))}
                  />
                </div>
              );
            })}
          </fieldset>
        ) : null}

        {groups.map(({ location, list }) => (
          <fieldset key={location} className="space-y-3">
            <legend className="mb-1 text-sm font-semibold text-foreground">{groupTitle[location]}</legend>
            {list.map((p) => {
              const key = `${p.in}:${p.name}`;
              const fieldId = `${id}-${p.in}-${p.name}`;
              return (
                <div key={key}>
                  <label htmlFor={fieldId} className="mb-1 flex flex-wrap items-baseline gap-x-2 text-sm text-foreground">
                    <code className="font-mono">{p.name}</code>
                    <code className="font-mono text-xs text-muted-foreground">{p.type}</code>
                    {p.required ? <span className="text-xs font-medium">{t("required")}</span> : null}
                  </label>
                  <input
                    id={fieldId}
                    className={input}
                    required={p.required}
                    spellCheck={false}
                    placeholder={p.example}
                    value={values[key] ?? ""}
                    onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
                  />
                </div>
              );
            })}
          </fieldset>
        ))}

        {props.contentType ? (
          <div>
            <label htmlFor={`${id}-body`} className="mb-1 flex flex-wrap items-baseline gap-x-2 text-sm font-semibold text-foreground">
              {t("apiBody")}
              <code className="font-mono text-xs font-normal text-muted-foreground">{props.contentType}</code>
            </label>
            <textarea
              id={`${id}-body`}
              className={cn(input, "min-h-40 py-2 leading-relaxed")}
              dir="ltr"
              spellCheck={false}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={busy}
            className={cn(
              focusRing,
              "inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-70"
            )}
          >
            {busy ? t("apiSending") : t("apiSend")}
          </button>
          <code className="font-mono text-xs break-all text-muted-foreground" dir="ltr">
            {method} {build().url}
          </code>
        </div>

        <div aria-live="polite">
          {result?.kind === "error" ? (
            <p role="alert" className="text-sm text-destructive">
              {t("apiRequestFailed", { error: result.message })}
            </p>
          ) : null}
          {result?.kind === "ok" ? (
            <div className="space-y-2">
              <p className="text-sm font-semibold text-foreground">
                {t("apiResponse")}: <span className="font-mono">{result.status} {result.statusText}</span>
                <span className="ms-2 font-normal text-muted-foreground">{t("apiDuration", { ms: result.ms })}</span>
              </p>
              {result.headers.length ? (
                <details className="rounded-md border border-border">
                  <summary className={cn(focusRing, "flex min-h-11 cursor-pointer items-center px-3 text-sm text-foreground")}>
                    {t("apiHeaders")}
                  </summary>
                  <pre className="overflow-x-auto border-t border-border px-3 py-2 font-mono text-xs text-foreground" dir="ltr">
                    {result.headers.map(([k, v]) => `${k}: ${v}`).join("\n")}
                  </pre>
                </details>
              ) : null}
              {result.body ? (
                <pre
                  tabIndex={0}
                  className={cn(focusRing, "max-h-96 overflow-auto rounded-md bg-muted px-3 py-2 font-mono text-xs text-foreground")}
                  dir="ltr"
                >
                  {pretty(result.body)}
                </pre>
              ) : null}
              {result.truncated ? <p className="text-xs text-muted-foreground">{t("apiTruncated")}</p> : null}
            </div>
          ) : null}
        </div>
      </form>
    </details>
  );
}
