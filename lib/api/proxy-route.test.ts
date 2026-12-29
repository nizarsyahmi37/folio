import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/proxy/route.server";

const URL_ = "https://docs.test/api/proxy";
const body = JSON.stringify({ url: "https://api.example.com/v1/notes", method: "GET" });

function post(headers: Record<string, string>, payload: BodyInit = body) {
  return POST(new Request(URL_, { method: "POST", headers, body: payload }));
}

const browser = { origin: "https://docs.test", "sec-fetch-site": "same-origin", "content-type": "application/json" };

describe("POST /api/proxy", () => {
  it("refuses requests that do not come from this site's pages", async () => {
    expect((await post({ "content-type": "application/json" })).status).toBe(403);
    expect((await post({ ...browser, origin: "https://evil.test" })).status).toBe(403);
    expect((await post({ ...browser, "sec-fetch-site": "cross-site" })).status).toBe(403);
  });

  it("only takes JSON", async () => {
    expect((await post({ ...browser, "content-type": "text/plain" })).status).toBe(415);
  });

  it("refuses large requests before reading them", async () => {
    const big = "x".repeat(3 * 1024 * 1024);
    expect((await post({ ...browser, "x-real-ip": "1.1.1.1" }, big)).status).toBe(413);
  });

  it("refuses hosts that are not the API's", async () => {
    const res = await post({ ...browser, "x-real-ip": "2.2.2.2" }, JSON.stringify({ url: "https://evil.test/", method: "GET" }));
    expect(res.status).toBe(403);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("limits each client", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 31; i++) {
      statuses.push((await post({ ...browser, "x-real-ip": "3.3.3.3" }, "{}")).status);
    }
    expect(statuses.slice(0, 30).every((s) => s === 400)).toBe(true);
    expect(statuses[30]).toBe(429);
  });
});
