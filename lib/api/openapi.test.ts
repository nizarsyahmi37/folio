import { describe, expect, it } from "vitest";
import type { ApiDocument } from "./document";
import { assertOpenApi, codeSamples, exampleRequest, findOperation, listOperations, statusLabel } from "./openapi";

const doc = {
  __file: "/spec.yaml",
  openapi: "3.1.0",
  servers: [{ url: "https://{region}.example.com/v1", variables: { region: { default: "eu" } } }],
  security: [{ bearer: [] }],
  components: {
    securitySchemes: {
      bearer: { type: "http", scheme: "bearer" },
      key: { type: "apiKey", in: "header", name: "X-Key" },
    },
  },
  paths: {
    "/items/{id}": {
      parameters: [
        { name: "id", in: "path", required: true, schema: { type: "string" } },
        { name: "verbose", in: "query", schema: { type: "boolean" }, description: "path level" },
      ],
      get: {
        operationId: "getItem",
        parameters: [{ name: "verbose", in: "query", schema: { type: "boolean" }, description: "operation level" }],
        responses: { "200": { description: "OK" } },
      },
      put: {
        operationId: "putItem",
        servers: [{ url: "https://upload.example.com" }],
        security: [{ key: [] }],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { type: "object", properties: { name: { type: "string", example: "it's" } } } } },
        },
        responses: { "204": { description: "Saved" } },
      },
    },
  },
} as unknown as ApiDocument;

describe("listOperations", () => {
  it("merges path and operation parameters, the operation's winning", () => {
    const op = findOperation(doc, "getItem");
    expect(op.parameters.map((p) => `${p.in}:${p.name}`)).toEqual(["path:id", "query:verbose"]);
    expect(op.parameters.find((p) => p.name === "verbose")?.description).toBe("operation level");
    expect(op.parameters.find((p) => p.name === "id")?.required).toBe(true);
  });

  it("fills in server variables and prefers the operation's servers", () => {
    expect(findOperation(doc, "getItem").servers).toEqual(["https://eu.example.com/v1"]);
    expect(findOperation(doc, "putItem").servers).toEqual(["https://upload.example.com"]);
  });

  it("resolves security, the operation's replacing the document's", () => {
    expect(findOperation(doc, "getItem").security.map((s) => s.map((x) => x.key))).toEqual([["bearer"]]);
    expect(findOperation(doc, "putItem").security[0][0]).toMatchObject({ key: "key", type: "apiKey", name: "X-Key" });
  });

  it("refuses duplicate operation ids", () => {
    const dup = {
      ...doc,
      paths: { "/a": { get: { operationId: "x", responses: {} } }, "/b": { get: { operationId: "x", responses: {} } } },
    } as unknown as ApiDocument;
    expect(() => listOperations(dup)).toThrow(/x/);
  });
});

describe("assertOpenApi", () => {
  it("explains that Swagger 2 needs converting", () => {
    expect(() => assertOpenApi({ __file: "/old.yaml", swagger: "2.0" } as unknown as ApiDocument)).toThrow(/Swagger 2/);
  });
});

describe("exampleRequest and codeSamples", () => {
  it("builds a request with auth placeholders and a JSON body", () => {
    const req = exampleRequest(doc, findOperation(doc, "putItem"));
    expect(req.method).toBe("PUT");
    expect(req.url).toMatch(/^https:\/\/upload\.example\.com\/items\/[^{}/]+$/);
    expect(req.headers).toContainEqual(["X-Key", "$API_KEY"]);
    expect(JSON.parse(req.body!)).toEqual({ name: "it's" });
  });

  it("writes curl, JavaScript and Python that read secrets from the environment", () => {
    const [curl, js, py] = codeSamples(exampleRequest(doc, findOperation(doc, "putItem")));
    expect(curl.code).toContain('-H "X-Key: ${API_KEY}"');
    expect(curl.code).toContain(`'{`);
    expect(curl.code).toContain(`it'\\''s`);
    expect(js.code).toContain("${process.env.API_KEY}");
    expect(js.code).toContain("JSON.stringify(");
    expect(py.code).toContain("import os");
    expect(py.code).toContain("json={");
  });

  it("sends a body that is not valid JSON as a string", () => {
    const [, js, py] = codeSamples({
      method: "POST",
      url: "https://x.test",
      headers: [],
      contentType: "application/json",
      body: "not json",
    });
    expect(js.code).toContain('body: "not json"');
    expect(py.code).toContain('data="not json"');
  });
});

describe("statusLabel", () => {
  it("names common statuses", () => {
    expect(statusLabel("200")).toBe("200 OK");
    expect(statusLabel("204")).toBe("204 No Content");
    expect(statusLabel("default")).toBe("Other responses");
  });
});
