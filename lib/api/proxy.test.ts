import { describe, expect, it } from "vitest";
import { allowedHosts, checkRequest, createRateLimit, forward, MAX_RESPONSE_BYTES, ProxyError } from "./proxy";

const hosts = new Set(["api.example.com"]);
const ok = { url: "https://api.example.com/v1/notes", method: "GET" };

function rejects(input: unknown, status: number) {
  try {
    checkRequest(input, hosts);
  } catch (error) {
    expect(error).toBeInstanceOf(ProxyError);
    expect((error as ProxyError).status).toBe(status);
    return;
  }
  throw new Error("expected the request to be refused");
}

describe("allowedHosts", () => {
  it("takes the hosts of the OpenAPI servers and the allow list", () => {
    const set = allowedHosts({
      sources: [{ type: "openapi", file: "content/api/notes.openapi.yaml", dir: "api/rest" }],
      playground: { enabled: true, allowedHosts: ["Staging.Example.com"] },
    });
    expect([...set].sort()).toEqual(["api.example.com", "staging.example.com"]);
  });
});

it("skips descriptions that are missing", () => {
  const set = allowedHosts({
    sources: [{ type: "openapi", file: "content/api/missing.yaml", dir: "api/x" }],
    playground: { enabled: true, allowedHosts: [] },
  });
  expect(set.size).toBe(0);
});

describe("checkRequest", () => {
  it("accepts a request to an allowed host", () => {
    expect(checkRequest({ ...ok, headers: [["Accept", "application/json"]] }, hosts)).toMatchObject(ok);
  });

  it("refuses other hosts, protocols and credentials in the URL", () => {
    rejects({ ...ok, url: "https://evil.example.net/" }, 403);
    rejects({ ...ok, url: "http://localhost:3000/" }, 403);
    rejects({ ...ok, url: "file:///etc/passwd" }, 400);
    rejects({ ...ok, url: "https://user:pass@api.example.com/" }, 400);
    rejects({ ...ok, url: "not a url" }, 400);
  });

  it("refuses unknown methods and connection headers", () => {
    rejects({ ...ok, method: "CONNECT" }, 400);
    rejects({ ...ok, headers: [["Host", "other"]] }, 400);
    rejects({ ...ok, headers: [["X-Forwarded-For", "1.2.3.4"]] }, 400);
    rejects({ ...ok, headers: [["Bad Name", "x"]] }, 400);
    rejects({ ...ok, headers: { Accept: "x" } }, 400);
  });

  it("refuses bodies over 1 MB", () => {
    rejects({ ...ok, method: "POST", body: "x".repeat(1024 * 1024 + 1) }, 413);
  });
});

describe("forward", () => {
  it("does not follow redirects and drops cookies", async () => {
    let init: RequestInit | undefined;
    const fake = (async (_url: string, options: RequestInit) => {
      init = options;
      return new Response("moved", { status: 302, headers: { location: "https://elsewhere.test", "set-cookie": "a=1" } });
    }) as unknown as typeof fetch;
    const result = await forward({ ...ok }, fake);
    expect(init?.redirect).toBe("manual");
    expect(result.status).toBe(302);
    expect(result.headers.map(([name]) => name)).toContain("location");
    expect(result.headers.map(([name]) => name)).not.toContain("set-cookie");
  });

  it("cuts long responses short", async () => {
    const fake = (async () => new Response("x".repeat(MAX_RESPONSE_BYTES + 10))) as unknown as typeof fetch;
    const result = await forward({ ...ok }, fake);
    expect(result.truncated).toBe(true);
    expect(result.body.length).toBe(MAX_RESPONSE_BYTES);
  });

  it("sends no body with GET", async () => {
    let init: RequestInit | undefined;
    const fake = (async (_url: string, options: RequestInit) => {
      init = options;
      return new Response("{}");
    }) as unknown as typeof fetch;
    await forward({ ...ok, body: "ignored" }, fake);
    expect(init?.body).toBeUndefined();
  });
});

describe("createRateLimit", () => {
  it("allows a number of requests a minute per client", () => {
    const allow = createRateLimit(2);
    expect(allow("a", 0)).toBe(true);
    expect(allow("a", 1)).toBe(true);
    expect(allow("a", 2)).toBe(false);
    expect(allow("b", 2)).toBe(true);
    expect(allow("a", 60_001)).toBe(true);
  });
});
