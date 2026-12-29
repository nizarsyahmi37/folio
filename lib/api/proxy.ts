import { apiConfig, type ApiConfig } from "./config";
import dns from "node:dns/promises";
import fs from "node:fs";
import { isIP } from "node:net";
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
const MAX_HEADERS = 50;
const MAX_HEADER_VALUE = 8 * 1024;
/** The JSON a playground request arrives in: the body plus room for the URL and headers. */
export const MAX_REQUEST_BYTES = MAX_BODY_BYTES * 2 + 512 * 1024;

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

/** Hosts named in `playground.allowedHosts`: the site's owner chose them, private addresses included. */
export function explicitHosts(config: ApiConfig = apiConfig): Set<string> {
  return new Set(config.playground.allowedHosts.map((h) => h.toLowerCase()));
}

/**
 * True for addresses that are not on the public internet: loopback,
 * private networks, link-local (cloud metadata), carrier-grade NAT,
 * multicast and reserved ranges.
 */
export function isPrivateAddress(address: string): boolean {
  const ip = address.replace(/^\[|\]$/g, "").toLowerCase();
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
  if (mapped) return isPrivateAddress(mapped[1]);
  const v4 = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(ip);
  if (v4) {
    const [a, b, c] = [Number(v4[1]), Number(v4[2]), Number(v4[3])];
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0 && c === 0) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  if (ip.includes(":")) {
    if (ip === "::" || ip === "::1") return true;
    const first = parseInt(ip.split(":")[0] || "0", 16);
    return (
      (first & 0xfe00) === 0xfc00 || // unique local fc00::/7
      (first & 0xffc0) === 0xfe80 || // link-local fe80::/10
      (first & 0xff00) === 0xff00 || // multicast
      ip.startsWith("64:ff9b:") // NAT64, which reaches IPv4 addresses
    );
  }
  return false;
}

type Lookup = (hostname: string) => Promise<{ address: string }[]>;

const systemLookup: Lookup = (hostname) => dns.lookup(hostname, { all: true, verbatim: true });

/**
 * Refuses hosts that resolve to private addresses, so a description's
 * `servers` (say `http://localhost:8080`) cannot reach this server's own
 * network. Hosts in `playground.allowedHosts` may.
 */
export async function checkAddress(url: string, explicit: Set<string>, lookup: Lookup = systemLookup): Promise<void> {
  const { host, hostname } = new URL(url);
  if (explicit.has(host.toLowerCase())) return;
  const name = hostname.replace(/^\[|\]$/g, "");
  let addresses: { address: string }[];
  try {
    addresses = isIP(name) ? [{ address: name }] : await lookup(name);
  } catch {
    throw new ProxyError(`Could not find ${hostname}`, 502);
  }
  if (!addresses.length || addresses.some(({ address }) => isPrivateAddress(address))) {
    throw new ProxyError(
      `${host} is on a private network. Add it to playground.allowedHosts in lib/api/config.ts to allow it.`,
      403
    );
  }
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
  if (headers.length > MAX_HEADERS) throw new ProxyError(`At most ${MAX_HEADERS} headers`, 400);
  for (const [name, value] of headers as [string, string][]) {
    if (BLOCKED_HEADERS.has(name.toLowerCase()) || !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name)) {
      throw new ProxyError(`The ${name} header cannot be set`, 400);
    }
    if (/[\r\n\0]/.test(value) || value.length > MAX_HEADER_VALUE) {
      throw new ProxyError(`The ${name} header's value is not allowed`, 400);
    }
  }
  if (body !== undefined && typeof body !== "string") throw new ProxyError("body must be a string", 400);
  if (typeof body === "string" && new TextEncoder().encode(body).length > MAX_BODY_BYTES) {
    throw new ProxyError("The body is larger than 1 MB", 413);
  }
  return { url: target.href, method: method.toUpperCase(), headers: headers as [string, string][], body: body as string | undefined };
}

/** Reads at most `limit` bytes of a response body. */
export async function readLimited(response: { body: ReadableStream<Uint8Array> | null }, limit: number): Promise<{ text: string; truncated: boolean }> {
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

/**
 * A per-client limit, so the proxy cannot be used to flood an API. When
 * too many clients are tracked at once it refuses new ones rather than
 * forgetting old ones, so rotating addresses does not reset it.
 */
export function createRateLimit(perMinute = 30, maxClients = 10_000) {
  const hits = new Map<string, number[]>();
  return (client: string, now = Date.now()): boolean => {
    const recent = (hits.get(client) ?? []).filter((t) => now - t < 60_000);
    if (recent.length >= perMinute) {
      hits.set(client, recent);
      return false;
    }
    if (!hits.has(client) && hits.size >= maxClients) {
      for (const [key, times] of hits) if (times.every((t) => now - t >= 60_000)) hits.delete(key);
      if (hits.size >= maxClients) return false;
    }
    recent.push(now);
    hits.set(client, recent);
    return true;
  };
}
