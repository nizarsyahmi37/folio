import { describe, expect, it } from "vitest";
import { allowedHosts, checkAddress, checkRequest, createRateLimit, forward, isPrivateAddress, MAX_RESPONSE_BYTES, ProxyError } from "./proxy";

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

  it("refuses too many headers and values that could split a request", () => {
    rejects({ ...ok, headers: Array.from({ length: 51 }, (_, i) => [`X-${i}`, "1"]) }, 400);
    rejects({ ...ok, headers: [["X-A", "1\r\nHost: evil"]] }, 400);
    rejects({ ...ok, headers: [["X-A", "x".repeat(9000)]] }, 400);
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

  it("refuses new clients when full, instead of forgetting the old ones", () => {
    const allow = createRateLimit(1, 2);
    expect(allow("a", 0)).toBe(true);
    expect(allow("b", 0)).toBe(true);
    expect(allow("c", 1)).toBe(false);
    expect(allow("a", 2)).toBe(false);
    // Once a minute has passed, old clients make room.
    expect(allow("c", 60_001)).toBe(true);
  });
});

describe("isPrivateAddress", () => {
  it("knows loopback, private, link-local and reserved addresses", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "::", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "[::1]", "64:ff9b::a00:1"]) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
    for (const ip of ["93.184.216.34", "172.32.0.1", "8.8.8.8", "2606:4700::1111", "100.128.0.1"]) {
      expect(isPrivateAddress(ip), ip).toBe(false);
    }
  });
});

describe("checkAddress", () => {
  const lookup = (map: Record<string, string[]>) => async (name: string) => {
    if (!map[name]) throw new Error("ENOTFOUND");
    return map[name].map((address) => ({ address }));
  };

  it("refuses hosts that resolve to a private address", async () => {
    const dns = lookup({ "api.example.com": ["93.184.216.34"], "internal.example.com": ["10.0.0.5"], "mixed.example.com": ["93.184.216.34", "127.0.0.1"] });
    await expect(checkAddress("https://api.example.com/x", new Set(), dns)).resolves.toBeUndefined();
    await expect(checkAddress("https://internal.example.com/x", new Set(), dns)).rejects.toMatchObject({ status: 403 });
    await expect(checkAddress("https://mixed.example.com/x", new Set(), dns)).rejects.toMatchObject({ status: 403 });
    await expect(checkAddress("http://127.0.0.1:8080/x", new Set(), dns)).rejects.toMatchObject({ status: 403 });
    await expect(checkAddress("http://[::1]/x", new Set(), dns)).rejects.toMatchObject({ status: 403 });
    await expect(checkAddress("https://nowhere.example.com/x", new Set(), dns)).rejects.toMatchObject({ status: 502 });
  });

  it("lets the site allow a private host by name", async () => {
    await expect(checkAddress("http://localhost:8080/x", new Set(["localhost:8080"]), lookup({}))).resolves.toBeUndefined();
  });
});
