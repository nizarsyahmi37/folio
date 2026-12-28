import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { ApiSource } from "./config";
import { firstSentence, generateSource, writeSources } from "./generate";

const rest: ApiSource = { type: "openapi", file: "content/api/notes.openapi.yaml", dir: "api/rest", title: "REST API" };

describe("firstSentence", () => {
  it("keeps the first sentence as plain text", () => {
    expect(firstSentence("Returns **notes**. Newest first.")).toBe("Returns notes.");
    expect(firstSentence(undefined)).toBeUndefined();
  });
});

describe("generateSource", () => {
  const files = generateSource(rest);

  it("makes a folder per tag with a page per operation", () => {
    expect(files.has("notes/list-notes.mdx")).toBe(true);
    expect(files.has("labels/meta.json")).toBe(true);
    const page = files.get("notes/list-notes.mdx")!;
    expect(page).toContain('method: "GET"');
    expect(page).toContain("# List notes");
    expect(page).toContain('<APIPage document="content/api/notes.openapi.yaml" operation="listNotes" />');
  });

  it("names each page in its folder's meta.json for the sidebar", () => {
    const meta = JSON.parse(files.get("notes/meta.json")!);
    expect(meta["list-notes"]).toEqual({ title: "List notes" });
    expect(JSON.parse(files.get("meta.json")!).index).toEqual({ title: "Overview" });
  });

  it("links the overview's endpoints with absolute paths", () => {
    expect(files.get("index.mdx")).toContain("](/docs/api/rest/notes/list-notes)");
  });

  it("puts every operation in one folder with groupBy none", () => {
    const flat = generateSource({ ...rest, groupBy: "none" });
    expect(flat.has("list-notes.mdx")).toBe(true);
    expect(flat.has("notes/list-notes.mdx")).toBe(false);
  });

  it("makes GraphQL and AsyncAPI pages", () => {
    const gql = generateSource({ type: "graphql", file: "content/api/notes.graphql", dir: "api/graphql" });
    expect(gql.get("queries/notes.mdx")).toContain('<GraphQLPage schema="content/api/notes.graphql" query="notes" />');
    expect(gql.has("types/note.mdx")).toBe(true);
    const events = generateSource({ type: "asyncapi", file: "content/api/notes.asyncapi.yaml", dir: "api/events" });
    expect(events.get("note-changes.mdx")).toContain('channel="noteChanges"');
  });
});

describe("writeSources", () => {
  let root: string | undefined;
  afterEach(() => {
    if (root) fs.rmSync(root, { recursive: true, force: true });
  });

  it("writes only changed files and removes pages it wrote before", () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "folio-api-"));
    const folder = path.join(root, "content/docs/api/rest");
    const first = writeSources([rest], root);
    expect(first[0].written).toBeGreaterThan(5);
    expect(writeSources([rest], root)[0].written).toBe(0);

    // A page from an operation that is gone, and a page the generator never wrote.
    const manifest = JSON.parse(fs.readFileSync(path.join(folder, ".folio-api.json"), "utf8"));
    manifest.files.push("old/gone.mdx");
    fs.writeFileSync(path.join(folder, ".folio-api.json"), JSON.stringify(manifest));
    fs.mkdirSync(path.join(folder, "old"));
    fs.writeFileSync(path.join(folder, "old/gone.mdx"), "# Gone");
    fs.writeFileSync(path.join(folder, "mine.mdx"), "# Mine");

    expect(writeSources([rest], root)[0].removed).toBe(1);
    expect(fs.existsSync(path.join(folder, "old"))).toBe(false);
    expect(fs.existsSync(path.join(folder, "mine.mdx"))).toBe(true);
  });

  it("refuses folders outside content/docs and two sources in one folder", () => {
    expect(() => writeSources([{ ...rest, dir: "../x" }], "/nowhere")).toThrow(/not a folder/);
    expect(() => writeSources([rest, { ...rest }], fs.mkdtempSync(path.join(os.tmpdir(), "folio-api-")))).toThrow(/two sources/);
  });
});
