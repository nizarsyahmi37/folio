import { apiConfig } from "@/lib/api/config";
import { allowedHosts, checkRequest, createRateLimit, forward, ProxyError } from "@/lib/api/proxy";

// The API playground's way out (components/docs/api/playground.tsx). Only
// requests from this site's own pages, only to the hosts of the API
// descriptions, at most 30 a minute per client. Left out of the static
// export, where the playground is turned off.

const limit = createRateLimit();
let hosts: Set<string> | undefined;

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  if (!apiConfig.playground.enabled) return json({ error: "The API playground is turned off" }, 404);
  // Browsers send these on cross-site requests; other sites may not use this proxy.
  const site = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");
  if ((site && site !== "same-origin") || (origin && origin !== new URL(request.url).origin)) {
    return json({ error: "Only this site's pages may use the playground" }, 403);
  }
  const client = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!limit(client)) return json({ error: "Too many requests. Wait a minute and try again." }, 429);
  let checked;
  try {
    hosts ??= allowedHosts();
    checked = checkRequest(await request.json().catch(() => null), hosts);
    return json(await forward(checked));
  } catch (error) {
    if (error instanceof ProxyError) return json({ error: error.message }, error.status);
    const err = error as Error & { cause?: { code?: string } };
    const host = checked ? new URL(checked.url).host : "the API";
    const message =
      err.name === "TimeoutError"
        ? `${host} did not answer within 15 seconds`
        : `Could not reach ${host}${err.cause?.code ? ` (${err.cause.code})` : ""}`;
    return json({ error: message }, 502);
  }
}
