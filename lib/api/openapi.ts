import path from "node:path";
import { deref, isObject, slugify, text, type ApiDocument, type Json } from "./document";
import { exampleValue, typeLabel } from "./schema";

export const METHODS = ["get", "put", "post", "delete", "options", "head", "patch", "trace"] as const;
export type Method = (typeof METHODS)[number];

export type Parameter = {
  name: string;
  in: "path" | "query" | "header" | "cookie";
  required: boolean;
  deprecated: boolean;
  description?: string;
  schema: unknown;
  example?: unknown;
};

export type SecurityScheme = {
  key: string;
  type: "http" | "apiKey" | "oauth2" | "openIdConnect" | "mutualTLS";
  /** `bearer` or `basic` for HTTP schemes. */
  scheme?: string;
  /** Header, query or cookie name for API keys. */
  name?: string;
  in?: "header" | "query" | "cookie";
  description?: string;
  bearerFormat?: string;
};

export type Operation = {
  id: string;
  method: Method;
  path: string;
  tags: string[];
  summary?: string;
  description?: string;
  deprecated: boolean;
  parameters: Parameter[];
  requestBody?: { required: boolean; description?: string; content: Record<string, Json> };
  responses: { status: string; description?: string; content: Record<string, Json>; headers: Record<string, Json> }[];
  /** Each entry is one way to authenticate; its schemes are all needed together. */
  security: SecurityScheme[][];
  servers: string[];
};

function name(doc: ApiDocument) {
  return path.relative(process.cwd(), doc.__file);
}

/** Checks that `doc` is OpenAPI 3; Swagger 2 needs converting first. */
export function assertOpenApi(doc: ApiDocument): void {
  if (typeof doc.openapi !== "string" || !doc.openapi.startsWith("3.")) {
    const hint = doc.swagger ? " Swagger 2.0 files need converting to OpenAPI 3 first." : "";
    throw new Error(`${name(doc)}: not an OpenAPI 3 document.${hint}`);
  }
  if (!isObject(doc.paths) && !isObject(doc.webhooks)) throw new Error(`${name(doc)}: has no paths`);
}

/** Server URLs with their `{variables}` set to their defaults. */
function serverUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isObject).map((server) => {
    let url = String(server.url ?? "/");
    const vars = isObject(server.variables) ? server.variables : {};
    for (const [key, v] of Object.entries(vars)) {
      if (isObject(v) && v.default !== undefined) url = url.replaceAll(`{${key}}`, String(v.default));
    }
    return url.replace(/\/$/, "") || "/";
  });
}

function parameters(doc: ApiDocument, ...lists: unknown[]): Parameter[] {
  const byKey = new Map<string, Parameter>();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const raw of list) {
      const p = deref<Json>(doc, raw);
      if (typeof p.name !== "string" || typeof p.in !== "string") continue;
      const content = isObject(p.content) ? (Object.values(p.content)[0] as Json | undefined) : undefined;
      byKey.set(`${p.in}:${p.name}`, {
        name: p.name,
        in: p.in as Parameter["in"],
        required: p.in === "path" || p.required === true,
        deprecated: p.deprecated === true,
        description: text(p.description),
        schema: p.schema ?? content?.schema ?? {},
        example: p.example ?? (isObject(p.examples) ? deref<Json>(doc, Object.values(p.examples)[0]).value : undefined),
      });
    }
  }
  return [...byKey.values()];
}

function securitySchemes(doc: ApiDocument, requirements: unknown): SecurityScheme[][] {
  if (!Array.isArray(requirements)) return [];
  const schemes = isObject(doc.components) && isObject(doc.components.securitySchemes) ? doc.components.securitySchemes : {};
  return requirements.filter(isObject).map((requirement) =>
    Object.keys(requirement).flatMap((key) => {
      const s = deref<Json>(doc, schemes[key]);
      if (!isObject(s) || typeof s.type !== "string") return [];
      return [
        {
          key,
          type: s.type as SecurityScheme["type"],
          ...(typeof s.scheme === "string" && { scheme: s.scheme.toLowerCase() }),
          ...(typeof s.name === "string" && { name: s.name }),
          ...(typeof s.in === "string" && { in: s.in as SecurityScheme["in"] }),
          ...(typeof s.bearerFormat === "string" && { bearerFormat: s.bearerFormat }),
          ...(text(s.description) && { description: text(s.description) }),
        },
      ];
    })
  );
}

/** Every operation in the document, in the order the paths list them. */
export function listOperations(doc: ApiDocument): Operation[] {
  assertOpenApi(doc);
  const out: Operation[] = [];
  const ids = new Set<string>();
  const rootServers = serverUrls(doc.servers);
  for (const [route, rawItem] of Object.entries(isObject(doc.paths) ? doc.paths : {})) {
    const item = deref<Json>(doc, rawItem);
    for (const method of METHODS) {
      const op = item[method];
      if (!isObject(op)) continue;
      const id = typeof op.operationId === "string" ? op.operationId : slugify(`${method} ${route}`);
      if (ids.has(id)) throw new Error(`${name(doc)}: two operations have the id "${id}"`);
      ids.add(id);
      const body = op.requestBody ? deref<Json>(doc, op.requestBody) : undefined;
      out.push({
        id,
        method,
        path: route,
        tags: Array.isArray(op.tags) ? op.tags.map(String) : [],
        summary: text(op.summary),
        description: text(op.description),
        deprecated: op.deprecated === true,
        parameters: parameters(doc, item.parameters, op.parameters),
        ...(body && {
          requestBody: {
            required: body.required === true,
            description: text(body.description),
            content: (isObject(body.content) ? body.content : {}) as Record<string, Json>,
          },
        }),
        responses: Object.entries(isObject(op.responses) ? op.responses : {}).map(([status, raw]) => {
          const r = deref<Json>(doc, raw);
          return {
            status,
            description: text(r.description),
            content: (isObject(r.content) ? r.content : {}) as Record<string, Json>,
            headers: (isObject(r.headers) ? r.headers : {}) as Record<string, Json>,
          };
        }),
        security: securitySchemes(doc, op.security ?? doc.security),
        servers: serverUrls(op.servers).length
          ? serverUrls(op.servers)
          : serverUrls(item.servers).length
            ? serverUrls(item.servers)
            : rootServers,
      });
    }
  }
  return out;
}

export function findOperation(doc: ApiDocument, id: string): Operation {
  const op = listOperations(doc).find((o) => o.id === id);
  if (!op) throw new Error(`${name(doc)}: no operation "${id}"`);
  return op;
}

/** The JSON-like media type to show first, if any. */
export function preferredMedia(content: Record<string, Json>): string | undefined {
  const types = Object.keys(content);
  return types.find((t) => /json/i.test(t)) ?? types[0];
}

/** The example for a media type: its own `example(s)`, else one from the schema. */
export function mediaExample(doc: ApiDocument, media: Json | undefined, mode: "request" | "response"): unknown {
  if (!media) return undefined;
  if (media.example !== undefined) return media.example;
  if (isObject(media.examples)) {
    const first = deref<Json>(doc, Object.values(media.examples)[0]);
    if (first?.value !== undefined) return first.value;
  }
  return exampleValue(doc, media.schema, mode);
}

export function parameterExample(doc: ApiDocument, p: Parameter): unknown {
  return p.example ?? exampleValue(doc, p.schema, "request");
}

export function parameterType(doc: ApiDocument, p: Parameter): string {
  return typeLabel(doc, p.schema);
}

/** A request with example values, the basis of the code samples and the playground. */
export type ExampleRequest = {
  method: string;
  url: string;
  headers: [string, string][];
  contentType?: string;
  body?: string;
};

function format(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}

export function exampleRequest(doc: ApiDocument, op: Operation, server = op.servers[0] ?? ""): ExampleRequest {
  let route = op.path;
  const query: string[] = [];
  const headers: [string, string][] = [];
  for (const p of op.parameters) {
    const value = parameterExample(doc, p);
    if (p.in === "path") route = route.replaceAll(`{${p.name}}`, encodeURIComponent(format(value ?? p.name)));
    else if (p.in === "query" && p.required) query.push(`${encodeURIComponent(p.name)}=${encodeURIComponent(format(value ?? ""))}`);
    else if (p.in === "header" && p.required) headers.push([p.name, format(value ?? "")]);
  }
  for (const scheme of op.security[0] ?? []) {
    if (scheme.type === "http" && scheme.scheme === "bearer") headers.push(["Authorization", "Bearer $TOKEN"]);
    else if (scheme.type === "http" && scheme.scheme === "basic") headers.push(["Authorization", "Basic $CREDENTIALS"]);
    else if (scheme.type === "apiKey" && scheme.in === "header" && scheme.name) headers.push([scheme.name, "$API_KEY"]);
    else if (scheme.type === "apiKey" && scheme.in === "query" && scheme.name) query.push(`${scheme.name}=$API_KEY`);
    else if (scheme.type === "oauth2" || scheme.type === "openIdConnect") headers.push(["Authorization", "Bearer $TOKEN"]);
  }
  const contentType = op.requestBody ? preferredMedia(op.requestBody.content) : undefined;
  let body: string | undefined;
  if (contentType) {
    const example = mediaExample(doc, op.requestBody!.content[contentType], "request");
    if (example !== undefined) body = typeof example === "string" ? example : JSON.stringify(example, null, 2);
    headers.push(["Content-Type", contentType]);
  }
  const url = `${server}${route}${query.length ? `?${query.join("&")}` : ""}`;
  return { method: op.method.toUpperCase(), url, headers, contentType, body };
}

const shellQuote = (value: string) => `'${value.replace(/'/g, `'\\''`)}'`;

/** The request as curl, JavaScript (fetch) and Python (requests). */
export function codeSamples(request: ExampleRequest): { lang: string; title: string; code: string }[] {
  const { method, url, headers, body } = request;
  const env = (value: string) => value.replace(/\$([A-Z_]+)/g, "${$1}");

  const curl = [`curl -X ${method} ${JSON.stringify(env(url))}`];
  for (const [key, value] of headers) curl.push(`  -H ${JSON.stringify(`${key}: ${env(value)}`)}`);
  if (body !== undefined) curl.push(`  --data ${shellQuote(body)}`);

  const jsHeaders = headers.map(([k, v]) => `    ${JSON.stringify(k)}: ${/\$/.test(v) ? `\`${v.replace(/\$([A-Z_]+)/g, "${process.env.$1}")}\`` : JSON.stringify(v)},`);
  const jsUrl = /\$/.test(url) ? `\`${url.replace(/\$([A-Z_]+)/g, "${process.env.$1}")}\`` : JSON.stringify(url);
  // A JSON body is written as code; anything else (or an example that is not valid JSON) as a string.
  let parsed: unknown;
  let isJson = false;
  if (body !== undefined && request.contentType && /json/i.test(request.contentType)) {
    try {
      parsed = JSON.parse(body);
      isJson = true;
    } catch {
      isJson = false;
    }
  }
  const js = [
    `const response = await fetch(${jsUrl}, {`,
    `  method: ${JSON.stringify(method)},`,
    ...(headers.length ? ["  headers: {", ...jsHeaders, "  },"] : []),
    ...(body !== undefined
      ? [isJson ? `  body: JSON.stringify(${body.replace(/\n/g, "\n  ")}),` : `  body: ${JSON.stringify(body)},`]
      : []),
    "});",
    "const data = await response.json();",
  ];

  const py = (v: string) => (/\$/.test(v) ? `f${JSON.stringify(v.replace(/\$([A-Z_]+)/g, '{os.environ["$1"]}')).replace(/\\"/g, "'")}` : JSON.stringify(v));
  const needsOs = [url, ...headers.map(([, v]) => v)].some((v) => /\$/.test(v));
  const python = [
    ...(needsOs ? ["import os", ""] : []),
    "import requests",
    "",
    `response = requests.request(`,
    `    ${JSON.stringify(method)},`,
    `    ${py(url)},`,
    ...(headers.length ? ["    headers={", ...headers.map(([k, v]) => `        ${JSON.stringify(k)}: ${py(v)},`), "    },"] : []),
    ...(body !== undefined
      ? [isJson ? `    json=${pythonLiteral(parsed, 4)},` : `    data=${JSON.stringify(body)},`]
      : []),
    ")",
    "data = response.json()",
  ];

  return [
    { lang: "bash", title: "curl", code: curl.join(" \\\n") },
    { lang: "js", title: "JavaScript", code: js.join("\n") },
    { lang: "python", title: "Python", code: python.join("\n") },
  ];
}

/** A JSON value written as Python. */
function pythonLiteral(value: unknown, indent: number): string {
  const pad = " ".repeat(indent);
  if (value === null) return "None";
  if (value === true) return "True";
  if (value === false) return "False";
  if (typeof value === "string" || typeof value === "number") return JSON.stringify(value);
  if (Array.isArray(value)) {
    if (!value.length) return "[]";
    return `[\n${value.map((v) => `${pad}    ${pythonLiteral(v, indent + 4)},`).join("\n")}\n${pad}]`;
  }
  const entries = Object.entries(value as Json);
  if (!entries.length) return "{}";
  return `{\n${entries.map(([k, v]) => `${pad}    ${JSON.stringify(k)}: ${pythonLiteral(v, indent + 4)},`).join("\n")}\n${pad}}`;
}

const STATUS: Record<string, string> = {
  "200": "OK", "201": "Created", "202": "Accepted", "204": "No Content", "301": "Moved Permanently", "302": "Found",
  "304": "Not Modified", "400": "Bad Request", "401": "Unauthorized", "403": "Forbidden", "404": "Not Found",
  "405": "Method Not Allowed", "409": "Conflict", "410": "Gone", "415": "Unsupported Media Type",
  "422": "Unprocessable Content", "429": "Too Many Requests", "500": "Internal Server Error",
  "502": "Bad Gateway", "503": "Service Unavailable", default: "Other responses",
};

/** `200` → `200 OK`; `4XX` and `default` read as written. */
export function statusLabel(status: string): string {
  const known = STATUS[status];
  if (status === "default") return known;
  return known ? `${status} ${known}` : status;
}

/** The security schemes, in words, for the page and the Markdown export. */
export function describeScheme(scheme: SecurityScheme): string {
  if (scheme.type === "http" && scheme.scheme === "bearer") {
    return `Bearer token${scheme.bearerFormat ? ` (${scheme.bearerFormat})` : ""} in the Authorization header`;
  }
  if (scheme.type === "http" && scheme.scheme === "basic") return "Basic authentication (user name and password)";
  if (scheme.type === "http") return `HTTP ${scheme.scheme ?? ""} authentication`.trim();
  if (scheme.type === "apiKey") return `API key in the ${scheme.name} ${scheme.in === "query" ? "query parameter" : scheme.in}`;
  if (scheme.type === "oauth2") return "OAuth 2.0 access token in the Authorization header";
  if (scheme.type === "openIdConnect") return "OpenID Connect token in the Authorization header";
  return "Mutual TLS";
}
