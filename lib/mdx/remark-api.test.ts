import type { Heading, Root } from "mdast";
import { toString } from "mdast-util-to-string";
import type { MdxJsxFlowElement } from "mdast-util-mdx-jsx";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { VFile } from "vfile";
import { describe, expect, it } from "vitest";
import { remarkApi } from "./remark-api";

async function expand(source: string) {
  const processor = unified().use(remarkParse).use(remarkMdx).use(remarkApi);
  const file = new VFile({ path: "content/docs/page.mdx", value: source });
  const tree = (await processor.run(processor.parse(file), file)) as Root;
  const headings: string[] = [];
  const components: string[] = [];
  visit(tree, "heading", (node: Heading) => void headings.push(`${node.depth} ${toString(node)}`));
  visit(tree, "mdxJsxFlowElement", (node: MdxJsxFlowElement) => void components.push(node.name ?? ""));
  return { tree, file, headings, components };
}

describe("remarkApi", () => {
  it("expands an OpenAPI operation into sections", async () => {
    const { headings, components, file } = await expand(
      `<APIPage document="content/api/notes.openapi.yaml" operation="createNote" />`
    );
    expect(headings).toEqual(
      expect.arrayContaining(["2 Authorization", "2 Request body", "2 Responses", "3 201 Created", "2 Example request"])
    );
    expect(components).toEqual(expect.arrayContaining(["APIEndpoint", "APISchema", "CodeGroup"]));
    expect(components).not.toContain("APIPage");
    expect(file.data.includes?.[0]).toMatch(/notes\.openapi\.yaml$/);
  });

  it("lists parameters in a type table", async () => {
    const { headings, components } = await expand(
      `<APIPage document="content/api/notes.openapi.yaml" operation="listNotes" />`
    );
    expect(headings).toContain("2 Query parameters");
    expect(components).toContain("TypeTable");
  });

  it("expands GraphQL fields and types", async () => {
    const field = await expand(`<GraphQLPage schema="content/api/notes.graphql" query="note" />`);
    expect(field.headings).toEqual(expect.arrayContaining(["2 Arguments", "2 Returns", "2 Example"]));
    const type = await expand(`<GraphQLPage schema="content/api/notes.graphql" type="LabelColor" />`);
    expect(type.headings).toContain("2 Values");
  });

  it("expands AsyncAPI channels", async () => {
    const { headings } = await expand(`<AsyncAPIPage document="content/api/notes.asyncapi.yaml" channel="noteChanges" />`);
    expect(headings).toEqual(expect.arrayContaining(["2 Parameters", "2 Operations", "2 Messages"]));
  });

  it("only reads descriptions inside the project", async () => {
    await expect(expand(`<APIPage document="../outside.yaml" operation="x" />`)).rejects.toThrow(/outside the project/);
    await expect(expand(`<APIPage document="/etc/hosts" operation="x" />`)).rejects.toThrow(/outside the project/);
  });

  it("names the page when the operation is missing", async () => {
    await expect(expand(`<APIPage document="content/api/notes.openapi.yaml" operation="nope" />`)).rejects.toThrow(
      /content\/docs\/page\.mdx[\s\S]*nope/
    );
  });
});
