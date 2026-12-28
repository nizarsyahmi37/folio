import { apiConfig, type ApiConfig } from "./config";
import fs from "node:fs";
import { loadDocument, resolveSpecPath } from "./document";
import { listOperations, METHODS } from "./openapi";

/** Request headers the playground may not set: they belong to the connection or to this site. */
const BLOCKED_HEADERS = new Set([
  "host",
  "connection",
  "content-length",
  "transfer-encoding",
  "keep-alive",
  "upgrade",
  "proxy-authorization",
  "te",
  "trailer",
  "forwarded",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-real-ip",
]);

/** Response headers not passed back: hop-by-hop, or ones that could act on this site. */
const DROPPED_RESPONSE_HEADERS = new Set(["set-cookie", "connection", "transfer-encoding", "keep-alive"]);

export const MAX_RESPONSE_BYTES = 1024 * 1024;
const MAX_BODY_BYTES = 1024 * 1024;
const TIMEOUT_MS = 15_000;

/**
 * Hosts the playground may reach: those in the OpenAPI descriptions'
 * `servers`, and `playground.allowedHosts`.
 */
export function allowedHosts(config: ApiConfig = apiConfig): Set<string> {
  const hosts = new Set(config.playground.allowedHosts.map((h) => h.toLowerCase()));
  for (const source of config.sources) {
    if (source.type !== "openapi" || !fs.existsSync(resolveSpecPath(source.file))) continue;
    for (const op of listOperations(loadDocument(source.file))) {
      for (const server of op.servers) {
        try {
          const url = new URL(server);
          if (url.protocol === "https:" || url.protocol === "http:") hosts.add(url.host.toLowerCase());
        } catch {
          // A relative server URL is this site: no proxy needed.
        }
      }
    }
  }
  return hosts;
}

export type ProxyRequest = { url: string; method: string; headers?: [string, string][]; body?: string };

export class ProxyError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

/** Checks a playground request; throws a `ProxyError` saying what is wrong. */
export function checkRequest(input: unknown, hosts: Set<string>): ProxyRequest {
  if (!input || typeof input !== "object") throw new ProxyError("Expected a JSON object", 400);
  const { url, method, headers = [], body } = input as Record<string, unknown>;
  if (typeof url !== "string" || typeof method !== "string") throw new ProxyError("url and method are required", 400);
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    throw new ProxyError("url is not a valid URL", 400);
  }
  if (target.protocol !== "https:" && target.protocol !== "http:") throw new ProxyError("Only http and https URLs", 400);
  if (target.username || target.password) throw new ProxyError("URLs with credentials are not allowed", 400);
  if (!hosts.has(target.host.toLowerCase())) {
    throw new ProxyError(`${target.host} is not one of the API's servers. Add it to playground.allowedHosts in lib/api/config.ts.`, 403);
  }
  if (!(METHODS as readonly string[]).includes(method.toLowerCase())) throw new ProxyError(`Unknown method ${method}`, 400);
  if (!Array.isArray(headers) || !headers.every((h) => Array.isArray(h) && h.length === 2 && h.every((v) => typeof v === "string"))) {
    throw new ProxyError("headers must be a list of [name, value] pairs", 400);
  }
  for (const [name] of headers as [string, string][]) {
    if (BLOCKED_HEADERS.has(name.toLowerCase()) || !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name)) {
      throw new ProxyError(`The ${name} header cannot be set`, 400);
    }
  }
  if (body !== undefined && typeof body !== "string") throw new ProxyError("body must be a string", 400);
  if (typeof body === "string" && new TextEncoder().encode(body).length > MAX_BODY_BYTES) {
    throw new ProxyError("The body is larger than 1 MB", 413);
  }
  return { url: target.href, method: method.toUpperCase(), headers: headers as [string, string][], body: body as string | undefined };
}

/** Reads at most `limit` bytes of a response body. */
async function readLimited(response: Response, limit: number): Promise<{ text: string; truncated: boolean }> {
  if (!response.body) return { text: "", truncated: false };
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let truncated = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (size + value.length > limit) {
      chunks.push(value.subarray(0, limit - size));
      truncated = true;
      await reader.cancel();
      break;
    }
    chunks.push(value);
    size += value.length;
  }
  const all = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    all.set(chunk, offset);
    offset += chunk.length;
  }
  return { text: new TextDecoder().decode(all), truncated };
}

/**
 * Sends a checked request. Redirects are returned, not followed, so they
 * cannot lead to another host.
 */
export async function forward(request: ProxyRequest, fetcher: typeof fetch = fetch) {
  const hasBody = request.body !== undefined && !["GET", "HEAD"].includes(request.method);
  const response = await fetcher(request.url, {
    method: request.method,
    headers: request.headers,
    body: hasBody ? request.body : undefined,
    redirect: "manual",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const { text, truncated } = await readLimited(response, MAX_RESPONSE_BYTES);
  return {
    status: response.status,
    statusText: response.statusText,
    headers: [...response.headers.entries()].filter(([name]) => !DROPPED_RESPONSE_HEADERS.has(name.toLowerCase())),
    body: text,
    truncated,
  };
}

/** A small per-client limit, so the proxy cannot be used to flood an API. */
export function createRateLimit(perMinute = 30) {
  const hits = new Map<string, number[]>();
  return (client: string, now = Date.now()): boolean => {
    const recent = (hits.get(client) ?? []).filter((t) => now - t < 60_000);
    if (recent.length >= perMinute) {
      hits.set(client, recent);
      return false;
    }
    recent.push(now);
    hits.set(client, recent);
    if (hits.size > 10_000) hits.clear();
    return true;
  };
}
