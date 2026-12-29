import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { ApiSource } from "./config";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { firstSentence, generateSource, writeSources } from "./generate";

/** The MDX node types in a page other than the generated component tags and the note. */
function mdxNodes(mdx: string): string[] {
  const body = mdx.replace(/^---[\s\S]*?---\n/, "");
  const kinds: string[] = [];
  visit(unified().use(remarkParse).use(remarkMdx).parse(body), (node) => {
    if (!/^mdx/.test(node.type)) return;
    const name = (node as { name?: string }).name;
    if (node.type === "mdxJsxFlowElement" && name && /^(APIPage|GraphQLPage|AsyncAPIPage)$/.test(name)) return;
    if (node.type === "mdxFlowExpression" && /^\/\*[\s\S]*\*\/$/.test((node as { value: string }).value.trim())) return;
    kinds.push(`${node.type}${name ? `:${name}` : ""}`);
  });
  return kinds;
}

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

describe("text from the description", () => {
  let dir: string | undefined;
  afterEach(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  });

  it("is written as text, never as MDX expressions, JSX or imports", () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "folio-api-"));
    const file = path.join(dir, "evil.json");
    fs.writeFileSync(
      file,
      JSON.stringify({
        openapi: "3.1.0",
        info: { title: "Evil {1+1}", version: "1`0", description: "Hi {process.exit(1)} <b>x</b>\n\nexport const x = 1" },
        servers: [{ url: "https://api.example.com", description: "<img src=x onerror=alert(1)>" }],
        tags: [{ name: "Tag <T>", description: "import fs from 'fs'" }],
        components: { securitySchemes: { "k{e}y": { type: "apiKey", in: "header", name: "X", description: "{danger}" } } },
        paths: {
          "/a|b/{id}": {
            get: { operationId: "index", tags: ["Tag <T>"], summary: "Get {id} | <Note>", description: "{x}", responses: {} },
          },
          "/c": { get: { operationId: "other", tags: ["tag-t"], responses: {} } },
        },
      })
    );
    const files = generateSource({ type: "openapi", file, dir: "api/evil" });
    for (const [name, content] of files) {
      if (name.endsWith(".mdx")) expect(mdxNodes(content), name).toEqual([]);
    }
    // An operation named "index" and two tags with the same slug get their own pages and folders.
    expect(files.get("index.mdx")).toContain("Version");
    expect([...files.keys()]).toEqual(expect.arrayContaining(["tag-t/index-2.mdx", "tag-t-2/other.mdx"]));
    expect(files.get("index.mdx")).toContain("](/docs/api/evil/tag-t/index-2)");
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

  it("never deletes outside its folder, whatever the manifest says", () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "folio-api-"));
    const folder = path.join(root, "content/docs/api/rest");
    writeSources([rest], root);
    const outside = path.join(root, "keep.mdx");
    fs.writeFileSync(outside, "# Keep");
    const manifest = JSON.parse(fs.readFileSync(path.join(folder, ".folio-api.json"), "utf8"));
    manifest.files.push("../../../../keep.mdx", outside);
    fs.writeFileSync(path.join(folder, ".folio-api.json"), JSON.stringify(manifest));
    writeSources([rest], root);
    expect(fs.existsSync(outside)).toBe(true);
  });

  it("refuses folders outside content/docs and two sources in one folder", () => {
    expect(() => writeSources([{ ...rest, dir: "../x" }], "/nowhere")).toThrow(/not a folder/);
    expect(() => writeSources([rest, { ...rest }], fs.mkdtempSync(path.join(os.tmpdir(), "folio-api-")))).toThrow(/two sources/);
  });
});
