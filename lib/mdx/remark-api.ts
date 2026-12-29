import path from "node:path";
import type { Code, Heading, Paragraph, PhrasingContent, Root, RootContent } from "mdast";
import type { MdxJsxFlowElement } from "mdast-util-mdx-jsx";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import type { VFile } from "vfile";
import { ACTION_LABELS, asyncServers, findChannel } from "@/lib/api/asyncapi";
import { apiConfig } from "@/lib/api/config";
import { deref, loadDocument, resolveSpecPath, slugify, type ApiDocument } from "@/lib/api/document";
import {
  argumentRows,
  exampleOperation,
  fieldSignature,
  loadGraphQLSchema,
  memberRows,
  namedType,
  relatedTypes,
  rootField,
  typeDefinition,
  typeKindLabel,
  type GraphQLKind,
} from "@/lib/api/graphql";
import {
  codeSamples,
  describeScheme,
  exampleRequest,
  findOperation,
  mediaExample,
  parameterExample,
  parameterType,
  preferredMedia,
  statusLabel,
  type Operation,
} from "@/lib/api/openapi";
import { exampleValue, schemaTree, typeLabel } from "@/lib/api/schema";
import { isStaticExport } from "@/lib/static-export";
import { attribute, jsxElement } from "./jsx";

const API_COMPONENTS = new Set(["APIPage", "GraphQLPage", "AsyncAPIPage"]);

const markdownParser = unified().use(remarkParse).use(remarkGfm);

/** A Markdown description from an API file, as page content. Raw HTML becomes text. */
function markdown(value: string | undefined): RootContent[] {
  if (!value) return [];
  const tree = markdownParser.parse(value) as Root;
  visit(tree, "html", (node, index, parent) => {
    if (index === undefined || !parent) return;
    (parent.children as RootContent[]).splice(index, 1, { type: "text", value: node.value } as RootContent);
  });
  // Headings inside descriptions would compete with the page's own.
  visit(tree, "heading", (node: Heading) => {
    node.depth = Math.max(node.depth, 4) as Heading["depth"];
  });
  return tree.children;
}

const heading = (depth: 2 | 3 | 4, value: string): Heading => ({ type: "heading", depth, children: [{ type: "text", value }] });
const paragraph = (children: PhrasingContent[]): Paragraph => ({ type: "paragraph", children });
const text = (value: string): PhrasingContent => ({ type: "text", value });
const code = (value: string): PhrasingContent => ({ type: "inlineCode", value });
const block = (lang: string, value: string, title?: string): Code => ({ type: "code", lang, meta: title ? `title="${title}"` : null, value });
const pretty = (value: unknown) => (typeof value === "string" ? value : JSON.stringify(value, null, 2));

function typeTable(rows: Record<string, unknown>): MdxJsxFlowElement {
  return jsxElement("TypeTable", { type: JSON.stringify(rows) });
}

function schemaView(doc: ApiDocument, schema: unknown): MdxJsxFlowElement {
  return jsxElement("APISchema", { schema: JSON.stringify(schemaTree(doc, schema)) });
}

const LOCATIONS = [
  ["path", "Path parameters"],
  ["query", "Query parameters"],
  ["header", "Headers"],
  ["cookie", "Cookies"],
] as const;

function operationNodes(doc: ApiDocument, op: Operation): RootContent[] {
  const out: RootContent[] = [
    jsxElement("APIEndpoint", {
      method: op.method,
      path: op.path,
      servers: op.servers.length ? JSON.stringify(op.servers) : undefined,
      deprecated: op.deprecated,
    }),
    ...markdown(op.description),
  ];

  const request = exampleRequest(doc, op);
  if (apiConfig.playground.enabled && !isStaticExport) {
    out.push(
      jsxElement("APIPlayground", {
        method: op.method,
        path: op.path,
        servers: JSON.stringify(op.servers),
        parameters: JSON.stringify(
          op.parameters.map((p) => ({
            name: p.name,
            in: p.in,
            required: p.required,
            type: parameterType(doc, p),
            example: (() => {
              const value = parameterExample(doc, p);
              return value === undefined ? undefined : typeof value === "string" ? value : JSON.stringify(value);
            })(),
          }))
        ),
        body: request.body,
        contentType: request.contentType,
        security: JSON.stringify(op.security[0] ?? []),
      })
    );
  }

  if (op.security.length && op.security.some((s) => s.length)) {
    out.push(heading(2, "Authorization"));
    const items = op.security.map((schemes) => schemes.map(describeScheme).join(", and "));
    out.push(
      items.length === 1
        ? paragraph([text(items[0] + ".")])
        : {
            type: "list",
            ordered: false,
            spread: false,
            children: items.map((item) => ({ type: "listItem", spread: false, children: [paragraph([text(item)])] })),
          }
    );
  }

  for (const [location, title] of LOCATIONS) {
    const params = op.parameters.filter((p) => p.in === location);
    if (!params.length) continue;
    out.push(heading(2, title));
    out.push(
      typeTable(
        Object.fromEntries(
          params.map((p) => {
            const schema = p.schema as Record<string, unknown>;
            const def = schema && typeof schema === "object" && "default" in schema ? JSON.stringify(schema.default) : undefined;
            return [
              p.name,
              {
                type: parameterType(doc, p),
                ...(p.description && { description: p.description }),
                ...(def !== undefined && { default: def }),
                ...(p.required && { required: true }),
                ...(p.deprecated && { deprecated: true }),
              },
            ];
          })
        )
      )
    );
  }

  if (op.requestBody) {
    out.push(heading(2, "Request body"));
    const types = Object.keys(op.requestBody.content);
    out.push(
      paragraph([
        ...types.flatMap((t, i) => (i ? [text(", "), code(t)] : [code(t)])),
        ...(op.requestBody.required ? [text(", required")] : [text(", optional")]),
      ])
    );
    out.push(...markdown(op.requestBody.description));
    const media = preferredMedia(op.requestBody.content);
    const schema = media ? op.requestBody.content[media]?.schema : undefined;
    if (schema) out.push(schemaView(doc, schema));
  }

  if (op.responses.length) {
    out.push(heading(2, "Responses"));
    for (const response of op.responses) {
      out.push(heading(3, statusLabel(response.status)));
      out.push(...markdown(response.description));
      const media = preferredMedia(response.content);
      if (media) {
        out.push(paragraph([code(media)]));
        const schema = response.content[media]?.schema;
        if (schema) out.push(schemaView(doc, schema));
      }
      const headers = Object.entries(response.headers);
      if (headers.length) {
        out.push(paragraph([text("Headers:")]));
        out.push(
          typeTable(
            Object.fromEntries(
              headers.map(([name, raw]) => {
                const h = deref<Record<string, unknown>>(doc, raw);
                return [name, { type: typeLabel(doc, h.schema ?? {}), ...(typeof h.description === "string" && { description: h.description }) }];
              })
            )
          )
        );
      }
    }
  }

  out.push(heading(2, "Example request"));
  out.push(
    jsxElement(
      "CodeGroup",
      { groupId: "api-language" },
      codeSamples(request).map((sample) => block(sample.lang, sample.code, sample.title))
    )
  );

  const ok = op.responses.find((r) => /^2/.test(r.status) && preferredMedia(r.content));
  if (ok) {
    const media = preferredMedia(ok.content)!;
    const example = mediaExample(doc, ok.content[media], "response");
    if (example !== undefined) {
      out.push(heading(2, "Example response"));
      out.push(block(/json/i.test(media) ? "json" : "text", pretty(example), statusLabel(ok.status)));
    }
  }
  return out;
}

const link = (label: string, url: string): PhrasingContent => ({ type: "link", url, children: [code(label)] });

/** Links from a GraphQL page to type pages: `../types/note` from a query, `./note` from a type. */
function typeLink(name: string, fromKind: GraphQLKind): string {
  return `${fromKind === "type" ? "." : "../types"}/${slugify(name)}`;
}

function graphqlNodes(file: string, kind: GraphQLKind, name: string): RootContent[] {
  const schema = loadGraphQLSchema(file);
  const out: RootContent[] = [];
  if (kind === "type") {
    const type = namedType(schema, name);
    out.push(paragraph([text(`${typeKindLabel(type)} type`)]));
    out.push(block("graphql", typeDefinition(type)));
    out.push(...markdown(type.description ?? undefined));
    const rows = memberRows(type);
    if (rows && Object.keys(rows).length) {
      const label = typeKindLabel(type) === "Enum" ? "Values" : "Fields";
      out.push(heading(2, label), typeTable(rows));
    }
    const related = relatedTypes(type);
    if (related.length) {
      out.push(heading(2, typeKindLabel(type) === "Union" ? "Possible types" : "Related types"));
      out.push(paragraph(related.flatMap((n, i) => (i ? [text(", "), link(n, typeLink(n, kind))] : [link(n, typeLink(n, kind))]))));
    }
    return out;
  }
  const field = rootField(schema, kind, name);
  out.push(block("graphql", fieldSignature(field, kind)));
  out.push(...markdown(field.description ?? undefined));
  if (field.deprecationReason) out.push(paragraph([text(`Deprecated: ${field.deprecationReason}`)]));
  if (field.args.length) out.push(heading(2, "Arguments"), typeTable(argumentRows(field.args)));
  out.push(heading(2, "Returns"));
  const related = relatedTypes(field);
  const returns = String(field.type);
  const named = returns.replace(/[[\]!]/g, "");
  out.push(paragraph(related.includes(named) ? [link(returns, typeLink(named, kind))] : [code(returns)]));
  const example = exampleOperation(kind, field);
  out.push(heading(2, "Example"));
  out.push(block("graphql", example.query, "Operation"));
  if (example.variables) out.push(block("json", example.variables, "Variables"));
  const others = related.filter((n) => n !== named);
  if (others.length) {
    out.push(heading(2, "Related types"));
    out.push(paragraph(others.flatMap((n, i) => (i ? [text(", "), link(n, typeLink(n, kind))] : [link(n, typeLink(n, kind))]))));
  }
  return out;
}

function asyncApiNodes(doc: ApiDocument, id: string): RootContent[] {
  const channel = findChannel(doc, id);
  const out: RootContent[] = [
    jsxElement("APIEndpoint", {
      method: "channel",
      path: channel.address,
      servers: JSON.stringify(asyncServers(doc).map((s) => s.url)),
    }),
    ...markdown(channel.description),
  ];
  if (channel.parameters.length) {
    out.push(heading(2, "Parameters"));
    out.push(
      typeTable(
        Object.fromEntries(
          channel.parameters.map((p) => [
            p.name,
            {
              type: p.schema ? typeLabel(doc, p.schema) : p.enum ? p.enum.map((v) => JSON.stringify(v)).join(" | ") : "string",
              ...(p.description && { description: p.description }),
              ...(p.default !== undefined && { default: p.default }),
              required: true,
            },
          ])
        )
      )
    );
  }
  const messageTitle = (msgId: string) => {
    const m = channel.messages.find((x) => x.id === msgId);
    return m?.title ?? m?.id ?? msgId;
  };
  if (channel.operations.length) {
    out.push(heading(2, "Operations"));
    for (const op of channel.operations) {
      out.push(heading(3, op.summary ? `${ACTION_LABELS[op.action]}: ${op.summary}` : ACTION_LABELS[op.action]));
      out.push(paragraph([code(op.id)]));
      out.push(...markdown(op.description));
      if (op.messages.length) {
        out.push(paragraph([text("Messages: "), ...op.messages.flatMap((m, i) => (i ? [text(", "), text(messageTitle(m))] : [text(messageTitle(m))]))]));
      }
    }
  }
  if (channel.messages.length) {
    out.push(heading(2, "Messages"));
    for (const message of channel.messages) {
      out.push(heading(3, message.title ?? message.id));
      if (message.summary) out.push(paragraph([text(message.summary)]));
      out.push(...markdown(message.description));
      if (message.contentType) out.push(paragraph([code(message.contentType)]));
      if (message.payload !== undefined) out.push(heading(4, "Payload"), schemaView(doc, message.payload));
      if (message.headers !== undefined) out.push(heading(4, "Headers"), schemaView(doc, message.headers));
      const example = message.examples[0] ?? (message.payload !== undefined ? exampleValue(doc, message.payload) : undefined);
      if (example !== undefined) out.push(heading(4, "Example"), block("json", pretty(example)));
    }
  }
  return out;
}

/**
 * `<APIPage document="api.yaml" operation="listNotes" />`,
 * `<GraphQLPage schema="schema.graphql" query="notes" />` (or `mutation`,
 * `subscription`, `type`) and `<AsyncAPIPage document="events.yaml"
 * channel="notes" />` become the page's content at build time: headings,
 * parameter tables, schemas and code samples, so the table of contents,
 * search and the Markdown version see them. Paths start at the project
 * root. The files read are added to `file.data.includes`.
 */
/** A page may only read API descriptions inside the project. */
function projectFile(file: string): string {
  const full = resolveSpecPath(file);
  const relative = path.relative(process.cwd(), full);
  if (relative.startsWith("..") || path.isAbsolute(relative)) throw new Error(`${file} is outside the project`);
  return full;
}

export function remarkApi() {
  return (tree: Root, file: VFile) => {
    visit(tree, "mdxJsxFlowElement", (node: MdxJsxFlowElement, index, parent) => {
      if (!node.name || !API_COMPONENTS.has(node.name) || index === undefined || !parent) return;
      const where = file.path ?? "page";
      let nodes: RootContent[];
      try {
        if (node.name === "GraphQLPage") {
          const schemaFile = attribute(node, "schema");
          const kind = (["query", "mutation", "subscription", "type"] as const).find((k) => attribute(node, k));
          if (!schemaFile || !kind) throw new Error("<GraphQLPage> needs schema and one of query, mutation, subscription or type");
          (file.data.includes ??= []).push(projectFile(schemaFile));
          nodes = graphqlNodes(schemaFile, kind, attribute(node, kind)!);
        } else {
          const documentFile = attribute(node, "document");
          const key = node.name === "APIPage" ? "operation" : "channel";
          const id = attribute(node, key);
          if (!documentFile || !id) throw new Error(`<${node.name}> needs document and ${key}`);
          (file.data.includes ??= []).push(projectFile(documentFile));
          const doc = loadDocument(documentFile);
          nodes = node.name === "APIPage" ? operationNodes(doc, findOperation(doc, id)) : asyncApiNodes(doc, id);
        }
      } catch (error) {
        throw new Error(`${where}: ${(error as Error).message}`);
      }
      parent.children.splice(index, 1, ...(nodes as typeof parent.children));
      return index + nodes.length;
    });
  };
}
