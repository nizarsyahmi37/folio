import { describe, expect, it } from "vitest";
import type { ApiDocument } from "./document";
import { exampleValue, schemaTree, typeLabel } from "./schema";

const doc = {
  __file: "/spec.yaml",
  openapi: "3.1.0",
  components: {
    schemas: {
      Note: {
        type: "object",
        required: ["title"],
        properties: {
          id: { type: "string", format: "uuid", readOnly: true },
          title: { type: "string", example: "Groceries" },
          secret: { type: "string", writeOnly: true },
          parent: { $ref: "#/components/schemas/Note" },
        },
      },
      Base: { type: "object", properties: { id: { type: "integer" } } },
      Extended: {
        allOf: [{ $ref: "#/components/schemas/Base" }, { type: "object", properties: { name: { type: "string" } } }],
      },
    },
  },
} as unknown as ApiDocument;

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });

describe("typeLabel", () => {
  it("names references, arrays, enums, formats and nullable types", () => {
    expect(typeLabel(doc, ref("Note"))).toBe("Note");
    expect(typeLabel(doc, { type: "array", items: ref("Note") })).toBe("Note[]");
    expect(typeLabel(doc, { type: "string", enum: ["a", "b"] })).toBe('"a" | "b"');
    expect(typeLabel(doc, { type: "string", format: "uuid" })).toBe("string<uuid>");
    expect(typeLabel(doc, { type: ["string", "null"] })).toBe("string | null");
    expect(typeLabel(doc, { type: "string", nullable: true })).toBe("string | null");
  });
});

describe("schemaTree", () => {
  it("lists properties with required and read-only flags", () => {
    const tree = schemaTree(doc, ref("Note"));
    const names = tree.children?.map((c) => c.name);
    expect(names).toEqual(["id", "title", "secret", "parent"]);
    expect(tree.children?.find((c) => c.name === "title")?.required).toBe(true);
    expect(tree.children?.find((c) => c.name === "id")?.readOnly).toBe(true);
  });

  it("stops at a schema that refers back to a parent", () => {
    const parent = schemaTree(doc, ref("Note")).children?.find((c) => c.name === "parent");
    expect(parent?.circular).toBe(true);
    expect(parent?.children).toBeUndefined();
  });

  it("merges allOf parts", () => {
    const names = schemaTree(doc, ref("Extended")).children?.map((c) => c.name);
    expect(names).toEqual(expect.arrayContaining(["id", "name"]));
  });
});

describe("exampleValue", () => {
  it("leaves read-only properties out of requests and write-only ones out of responses", () => {
    const request = exampleValue(doc, ref("Note"), "request") as Record<string, unknown>;
    const response = exampleValue(doc, ref("Note"), "response") as Record<string, unknown>;
    expect(request).not.toHaveProperty("id");
    expect(request).toHaveProperty("secret");
    expect(response).toHaveProperty("id");
    expect(response).not.toHaveProperty("secret");
    expect(response.title).toBe("Groceries");
  });

  it("prefers examples, then defaults, then enums", () => {
    expect(exampleValue(doc, { type: "integer", example: 7, default: 3 })).toBe(7);
    expect(exampleValue(doc, { type: "integer", default: 3 })).toBe(3);
    expect(exampleValue(doc, { type: "string", enum: ["x", "y"] })).toBe("x");
  });

  it("does not loop on recursive schemas", () => {
    expect(() => exampleValue(doc, ref("Note"))).not.toThrow();
  });
});
