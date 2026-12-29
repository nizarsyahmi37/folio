import { apiConfig } from "@/lib/api/config";
import {
  allowedHosts,
  checkAddress,
  checkRequest,
  createRateLimit,
  explicitHosts,
  forward,
  MAX_REQUEST_BYTES,
  ProxyError,
  readLimited,
  type ProxyRequest,
} from "@/lib/api/proxy";

// The API playground's way out (components/docs/api/playground.tsx). Only
// JSON requests from this site's own pages, only to the hosts of the API
// descriptions and never to private addresses unless the site allows them,
// at most 30 a minute per client and 300 a minute in all. Left out of the
// static export, where the playground is turned off.

const perClient = createRateLimit(30);
const overall = createRateLimit(300, 1);
let hosts: Set<string> | undefined;
let explicit: Set<string> | undefined;

const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });

/** The client's address, as the hosting platform reports it. */
function clientOf(request: Request): string {
  return (
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "local"
  );
}

export async function POST(request: Request) {
  if (!apiConfig.playground.enabled) return json({ error: "The API playground is turned off" }, 404);

  // Browsers say where a request comes from; anything that says nothing, or another site, is refused.
  const site = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");
  const ownOrigin = new URL(request.url).origin;
  if ((!site && !origin) || (site && site !== "same-origin") || (origin && origin !== ownOrigin)) {
    return json({ error: "Only this site's pages may use the playground" }, 403);
  }
  if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? "")) {
    return json({ error: "Send the request as application/json" }, 415);
  }
  if (Number(request.headers.get("content-length") ?? 0) > MAX_REQUEST_BYTES) {
    return json({ error: "The request is too large" }, 413);
  }
  if (!perClient(clientOf(request)) || !overall("all")) {
    return json({ error: "Too many requests. Wait a minute and try again." }, 429);
  }

  let checked: ProxyRequest | undefined;
  try {
    const { text, truncated } = await readLimited(request, MAX_REQUEST_BYTES);
    if (truncated) throw new ProxyError("The request is too large", 413);
    let input: unknown;
    try {
      input = JSON.parse(text);
    } catch {
      throw new ProxyError("Expected a JSON object", 400);
    }
    hosts ??= allowedHosts();
    explicit ??= explicitHosts();
    checked = checkRequest(input, hosts);
    await checkAddress(checked.url, explicit);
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
