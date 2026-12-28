import { buildSchema } from "graphql";
import { describe, expect, it } from "vitest";
import { exampleOperation, fieldSignature, listGraphQLEntries, memberRows, namedType, relatedTypes, rootField } from "./graphql";

const schema = buildSchema(`
  """A book."""
  type Book { id: ID!, title: String!, author: Author }
  type Author { name: String!, books: [Book!]! }
  enum Genre { FICTION, POETRY }
  input BookInput { title: String! }
  type Query { book(id: ID!, genre: Genre): Book, books: [Book!]! }
  type Mutation { addBook(input: BookInput!): Book! }
`);

describe("listGraphQLEntries", () => {
  it("lists root fields and declared types, without built-ins or root types", () => {
    const entries = listGraphQLEntries(schema).map((e) => `${e.kind}:${e.name}`);
    expect(entries).toEqual(expect.arrayContaining(["query:book", "query:books", "mutation:addBook", "type:Book", "type:Genre", "type:BookInput"]));
    expect(entries).not.toContain("type:Query");
    expect(entries).not.toContain("type:String");
    expect(entries.some((e) => e.includes("__"))).toBe(false);
  });
});

describe("fields", () => {
  it("writes a signature", () => {
    expect(fieldSignature(rootField(schema, "query", "book"), "query")).toContain("book(");
    expect(fieldSignature(rootField(schema, "query", "book"), "query")).toContain("): Book");
  });

  it("lists enum values and related types", () => {
    expect(Object.keys(memberRows(namedType(schema, "Genre")) ?? {})).toEqual(["FICTION", "POETRY"]);
    expect(relatedTypes(rootField(schema, "query", "book"))).toEqual(expect.arrayContaining(["Book", "Genre"]));
  });

  it("makes an example operation with variables for required arguments", () => {
    const { query, variables } = exampleOperation("query", rootField(schema, "query", "book"));
    expect(query).toMatch(/^query Book\(\$id: ID!\)/);
    expect(query).toContain("title");
    expect(JSON.parse(variables!)).toHaveProperty("id");
  });

  it("throws for a field that is not there", () => {
    expect(() => rootField(schema, "query", "nope")).toThrow();
  });
});
