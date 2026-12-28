import path from "node:path";
import type {
  Code,
  Html,
  ListItem,
  Paragraph,
  PhrasingContent,
  Root,
  RootContent,
  Table,
  TableCell,
  TableRow,
} from "mdast";
import type { MdxJsxFlowElement, MdxJsxTextElement } from "mdast-util-mdx-jsx";
import { toString } from "mdast-util-to-string";
import remarkDirective from "remark-directive";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import remarkStringify from "remark-stringify";
import { unified } from "unified";
import { VFile } from "vfile";
import { resolveCalloutType, type CalloutType } from "@/components/docs/mdx/callout";
import { attribute } from "@/lib/mdx/jsx";
import { literalProp } from "@/lib/mdx/literal";
import type { SchemaNode } from "@/lib/api/schema";
import { remarkAdmonition } from "@/lib/mdx/remark-admonition";
import { remarkApi } from "@/lib/mdx/remark-api";
import { resolveImage } from "@/lib/mdx/remark-image";
import { remarkInclude } from "@/lib/mdx/remark-include";
import { remarkLiteralProps } from "@/lib/mdx/remark-literal-props";
import { readTypeTable, type TypeTableEntry } from "@/lib/mdx/type-table";

type Jsx = MdxJsxFlowElement | MdxJsxTextElement;

export type MarkdownOptions = {
  /** Site origin, e.g. `https://docs.example.com`. Root-relative links and images get it. */
  baseUrl: string;
  /** The MDX file, for relative images, includes and `<AutoTypeTable>`. */
  filePath?: string;
};

/** GitHub alert names for each callout type. */
const ALERTS: Record<CalloutType, string> = {
  info: "NOTE",
  tip: "TIP",
  important: "IMPORTANT",
  warning: "WARNING",
  danger: "CAUTION",
};

/** Components that are only decoration or need a browser; dropped. */
const DROPPED = new Set(["InlineTOC", "Ad", "APIPlayground"]);

const text = (value: string): PhrasingContent => ({ type: "text", value });
const strong = (value: string): PhrasingContent => ({ type: "strong", children: [text(value)] });
const paragraph = (children: PhrasingContent[]): Paragraph => ({ type: "paragraph", children });
const raw = (value: string): Html => ({ type: "html", value });

function attr(node: Jsx, name: string): string | undefined {
  return attribute(node as MdxJsxFlowElement, name);
}

function isJsx(node: RootContent): node is Jsx {
  return node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement";
}

class Converter {
  constructor(private options: MarkdownOptions) {}

  /** Root-relative URLs become absolute, so the Markdown works anywhere. */
  url(url: string): string {
    if (url.startsWith("/") && !url.startsWith("//")) return this.options.baseUrl + url;
    return url;
  }

  asset(src: string): string {
    try {
      return this.url(resolveImage(src, this.options.filePath).url);
    } catch {
      return src;
    }
  }

  nodes(nodes: RootContent[]): RootContent[] {
    return nodes.flatMap((node) => this.node(node));
  }

  node(node: RootContent): RootContent[] {
    switch (node.type) {
      case "mdxjsEsm":
      case "mdxFlowExpression":
      case "mdxTextExpression":
        return [];
      case "mdxJsxFlowElement":
      case "mdxJsxTextElement":
        return this.jsx(node);
      case "code":
        return [cleanCode(node)];
      case "image":
        return [{ ...node, url: this.asset(node.url) }];
      case "link":
      case "definition":
        node.url = this.url(node.url);
        break;
      case "paragraph": {
        const blocks = blockElements(node);
        if (blocks) return blocks.flatMap((block) => this.jsx(block));
        break;
      }
    }
    if ("children" in node) {
      (node as { children: RootContent[] }).children = this.nodes(node.children as RootContent[]);
    }
    return [node];
  }

  jsx(node: Jsx): RootContent[] {
    const name = node.name ?? "";
    const children = () => this.nodes(node.children as RootContent[]);
    const inline = node.type === "mdxJsxTextElement";

    if (DROPPED.has(name)) return [];

    switch (name) {
      case "Callout":
        return [this.callout(node, children())];
      case "Tabs":
        return this.tabs(node);
      case "Steps":
        return this.steps(node);
      case "Tab":
        return this.tab(node, attr(node, "value"));
      case "Accordion": {
        const title = attr(node, "title");
        return [...(title ? [paragraph([strong(title)])] : []), ...children()];
      }
      case "Cards":
        return [this.cards(node.children as RootContent[])];
      case "Card":
        return [this.cards([node])];
      case "Files":
      case "Folder":
      case "File":
        return [fileTree(name === "Files" ? (node.children as RootContent[]) : [node])];
      case "TypeTable":
        return [typeTable(literalProp<Record<string, TypeTableEntry>>(attr(node, "type"), {}))];
      case "AutoTypeTable":
        return [this.autoTypeTable(node)];
      case "APIEndpoint": {
        const method = attr(node, "method") ?? "";
        const servers = literalProp<string[]>(attr(node, "servers"), []);
        const label = method === "channel" ? "Channel" : method.toUpperCase();
        return [
          paragraph([strong(label), text(" "), { type: "inlineCode", value: attr(node, "path") ?? "" }]),
          ...(servers.length ? [paragraph([text("Servers: "), ...servers.flatMap((s, i) => [...(i ? [text(", ")] : []), { type: "inlineCode", value: s } as PhrasingContent])])] : []),
        ];
      }
      case "APISchema":
        return [schemaList(literalProp<SchemaNode>(attr(node, "schema"), { type: "any" }))];
      case "Mermaid":
        return [{ type: "code", lang: "mermaid", value: attr(node, "chart") ?? toString(node) }];
      case "GithubInfo": {
        const owner = attr(node, "owner");
        const repo = attr(node, "repo");
        if (!owner || !repo) return [];
        const link: PhrasingContent = {
          type: "link",
          url: `https://github.com/${owner}/${repo}`,
          children: [text(`${owner}/${repo}`)],
        };
        return inline ? [link] : [paragraph([link])];
      }
      case "img":
      case "FolioImage": {
        const src = attr(node, "src");
        if (!src) return [];
        const image: PhrasingContent = { type: "image", url: this.asset(src), alt: attr(node, "alt") ?? "" };
        if (inline) return [image];
        const caption = attr(node, "caption");
        return [
          paragraph([image]),
          ...(caption ? [paragraph([{ type: "emphasis", children: [text(caption)] }])] : []),
        ];
      }
      case "FolioVideo": {
        const src = attr(node, "src");
        if (!src) return [];
        const link: PhrasingContent = {
          type: "link",
          url: this.asset(src),
          children: [text(attr(node, "title") ?? "Video")],
        };
        return inline ? [link] : [paragraph([link])];
      }
      case "kbd":
        return [{ type: "inlineCode", value: toString(node) }];
      case "br":
        return inline ? [{ type: "break" }] : [];
    }

    // Steps, CodeGroup, Accordions, plain HTML elements and components
    // this converter does not know: keep what is inside.
    return children();
  }

  callout(node: Jsx, content: RootContent[]): RootContent {
    const alert = `[!${ALERTS[resolveCalloutType(attr(node, "type"))]}]`;
    const title = attr(node, "title");
    const first = content[0];
    if (!title && first?.type === "paragraph") {
      first.children.unshift(raw(`${alert}\n`));
      return { type: "blockquote", children: content as never };
    }
    const head = paragraph(title ? [raw(`${alert}\n`), strong(title)] : [raw(alert)]);
    return { type: "blockquote", children: [head, ...content] as never };
  }

  tabs(node: Jsx): RootContent[] {
    const items = literalProp<string[]>(attr(node, "items"), []);
    let index = 0;
    return flatten(node.children as RootContent[]).flatMap((child) => {
      if (isJsx(child) && child.name === "Tab") {
        const label = attr(child, "value") ?? items[index] ?? `Tab ${index + 1}`;
        index++;
        return this.tab(child, label);
      }
      return this.node(child);
    });
  }

  tab(node: Jsx, label: string | undefined): RootContent[] {
    const content = this.nodes(node.children as RootContent[]);
    return label ? [paragraph([strong(label)]), ...content] : content;
  }

  /** Explicit `<Step>`s become a numbered list; heading steps stay headings. */
  steps(node: Jsx): RootContent[] {
    const out: RootContent[] = [];
    for (const child of flatten(node.children as RootContent[])) {
      if (isJsx(child) && child.name === "Step") {
        const item: ListItem = {
          type: "listItem",
          spread: false,
          children: this.nodes(child.children as RootContent[]) as never,
        };
        const last = out[out.length - 1];
        if (last?.type === "list" && last.ordered) last.children.push(item);
        else out.push({ type: "list", ordered: true, start: 1, spread: false, children: [item] });
      } else {
        out.push(...this.node(child));
      }
    }
    return out;
  }

  cards(nodes: RootContent[]): RootContent {
    const items: ListItem[] = [];
    for (const card of flatten(nodes)) {
      if (!isJsx(card) || card.name !== "Card") continue;
      const title = attr(card, "title") ?? "";
      const href = attr(card, "href");
      const description = attr(card, "description");
      const head: PhrasingContent[] = [
        href ? { type: "link", url: this.url(href), children: [text(title)] } : strong(title),
      ];
      if (description) head.push(text(`: ${description}`));
      const body = this.nodes(card.children as RootContent[]);
      items.push({ type: "listItem", spread: false, children: [paragraph(head), ...body] as never });
    }
    return { type: "list", ordered: false, spread: false, children: items };
  }

  autoTypeTable(node: Jsx): RootContent {
    const spec = attr(node, "path");
    const name = attr(node, "name");
    if (!spec || !name) return paragraph([]);
    const page = this.options.filePath;
    const base = spec.startsWith(".") && page ? path.dirname(page) : process.cwd();
    try {
      return typeTable(readTypeTable(path.resolve(base, spec), name));
    } catch {
      return paragraph([text("See the "), { type: "inlineCode", value: name }, text(` type in ${spec}.`)]);
    }
  }
}

/**
 * Components written on one line, such as `<Tab value="a">Text</Tab>`,
 * are parsed as text inside a paragraph. When a paragraph holds nothing
 * but components, they are blocks, each with its text as a paragraph.
 */
function blockElements(node: Paragraph): MdxJsxFlowElement[] | null {
  const content = node.children.filter((c) => !(c.type === "text" && c.value.trim() === ""));
  if (!content.length) return null;
  const blocks: MdxJsxFlowElement[] = [];
  for (const child of content) {
    if (child.type !== "mdxJsxTextElement" || !child.name || !/^[A-Z]/.test(child.name)) return null;
    blocks.push({
      ...child,
      type: "mdxJsxFlowElement",
      children: child.children.length ? [paragraph(child.children)] : [],
    } as MdxJsxFlowElement);
  }
  return blocks;
}

/** Children with such paragraphs replaced by the blocks inside them. */
function flatten(nodes: RootContent[]): RootContent[] {
  return nodes.flatMap((node) => (node.type === "paragraph" && blockElements(node)) || [node]);
}

/** Shiki notation comments, e.g. `// [!code highlight]`. */
const NOTATION = /\s*(?:\/\/|#|--|<!--|\/\*)\s*\[!code [^\]]*\]\s*(?:-->|\*\/)?/g;
/** Twoslash directives: queries (`// ^?`), compiler flags (`// @noErrors`) and cuts. */
const TWOSLASH = /^\s*\/\/\s*(?:\^[?|^]|@\w+|-{3}cut(?:-\w+)?-{3})/;

function cleanCode(node: Code): Code {
  const words = node.meta?.split(/\s+/).filter(Boolean) ?? [];
  const twoslash = words.includes("twoslash");
  const meta = words.filter((w) => w !== "twoslash" && w !== "ts2js").join(" ") || null;
  const lines = node.value
    .split("\n")
    // Lines removed in a diff are not part of the code, as with the copy button.
    .filter((line) => !/\[!code --\]/.test(line))
    .filter((line) => !(twoslash && TWOSLASH.test(line)))
    .map((line) => line.replace(NOTATION, ""));
  const lang = node.lang === "npm" ? "bash" : node.lang === "files" ? "text" : node.lang;
  return { ...node, lang, meta, value: lines.join("\n") };
}

function fileTree(nodes: RootContent[]): Code {
  const lines: string[] = [];
  const walk = (items: Jsx[], prefix: string, root: boolean) => {
    items.forEach((item, i) => {
      const last = i === items.length - 1;
      const folder = item.name === "Folder";
      const name = (attr(item, "name") ?? "") + (folder ? "/" : "");
      lines.push(root ? name : `${prefix}${last ? "└── " : "├── "}${name}`);
      if (folder) {
        const next = root ? "" : prefix + (last ? "    " : "│   ");
        walk(entries(item.children as RootContent[]), next, false);
      }
    });
  };
  const entries = (list: RootContent[]) =>
    list.filter((n): n is Jsx => isJsx(n) && (n.name === "Folder" || n.name === "File"));
  walk(entries(nodes), "", true);
  return { type: "code", lang: "text", value: lines.join("\n") };
}

/** A schema as a nested list: `name` (type, required): description. */
function schemaList(root: SchemaNode): RootContent {
  const item = (node: SchemaNode): ListItem => {
    const notes = [node.required && "required", node.deprecated && "deprecated", node.readOnly && "read-only", node.writeOnly && "write-only"].filter(Boolean);
    const code = (value: string) => ({ type: "inlineCode", value }) as PhrasingContent;
    const head: PhrasingContent[] = [
      ...(node.name !== undefined ? [code(node.name), text(" ")] : []),
      text("("),
      code(node.type),
      text(notes.length ? `, ${notes.join(", ")})` : ")"),
      ...(node.description ? [text(`: ${node.description.replace(/\s*\n\s*/g, " ")}`)] : []),
      ...(node.default ? [text(` Default: ${node.default}.`)] : []),
    ];
    const children: RootContent[] = [];
    if (node.children?.length) children.push(list(node.children));
    if (node.variants?.length) {
      children.push(paragraph([text("One of:")]));
      children.push(list(node.variants.map((v) => ({ ...v.node, name: undefined, type: v.label }))));
    }
    return { type: "listItem", spread: false, children: [paragraph(head), ...children] as never };
  };
  const list = (nodes: SchemaNode[]): RootContent => ({ type: "list", ordered: false, spread: false, children: nodes.map(item) });
  if (root.children?.length) return list(root.children);
  return list([root]);
}

/** Plain text with its `code spans` kept as code, so they are not escaped. */
function inlineCode(value: string): PhrasingContent[] {
  return value
    .split(/(`[^`]+`)/)
    .filter(Boolean)
    .map((part) => (/^`[^`]+`$/.test(part) ? { type: "inlineCode", value: part.slice(1, -1) } : text(part)));
}

function typeTable(rows: Record<string, TypeTableEntry>): Table {
  const cell = (children: PhrasingContent[]): TableCell => ({ type: "tableCell", children });
  const code = (value: string): PhrasingContent => ({ type: "inlineCode", value });
  const header: TableRow = {
    type: "tableRow",
    children: ["Prop", "Type", "Default", "Description"].map((h) => cell([text(h)])),
  };
  const body = Object.entries(rows).map(([name, row]): TableRow => {
    const notes = [row.required ? "required" : "", row.deprecated ? "deprecated" : ""].filter(Boolean);
    return {
      type: "tableRow",
      children: [
        cell([code(name), ...(notes.length ? [text(` (${notes.join(", ")})`)] : [])]),
        cell([code(row.type)]),
        cell(row.default ? [code(row.default)] : [text("-")]),
        cell(inlineCode((row.description ?? "").replace(/\s*\n\s*/g, " "))),
      ],
    };
  });
  return { type: "table", align: [], children: [header, ...body] };
}

function convert(options: MarkdownOptions) {
  const converter = new Converter(options);
  return (tree: Root) => {
    tree.children = converter.nodes(tree.children) as Root["children"];
  };
}

const STRINGIFY = {
  bullet: "-",
  emphasis: "_",
  rule: "-",
  fences: true,
  listItemIndent: "one",
  incrementListMarker: true,
} as const;

// Only plain Markdown is left by then. Without the MDX and directive
// syntaxes, `{`, `<` and `:` in text are not escaped.
const stringifier = unified().use(remarkGfm).use(remarkMath).use(remarkStringify, STRINGIFY);

/**
 * A page's MDX as plain Markdown, for agents and LLMs: includes are
 * resolved, components become their Markdown equivalents (callouts become
 * GitHub alerts, tabs become labelled sections, type tables become
 * tables) and anything that only works in the browser is dropped.
 */
export async function mdxToMarkdown(source: string, options: MarkdownOptions): Promise<string> {
  const processor = unified()
    .use(remarkParse)
    .use(remarkMdx)
    .use(remarkInclude)
    .use(remarkApi)
    .use(remarkGfm)
    .use(remarkDirective)
    .use(remarkAdmonition)
    .use(remarkMath)
    .use(remarkLiteralProps)
    .use(convert, options);
  const file = new VFile({ value: source, path: options.filePath });
  const tree = (await processor.run(processor.parse(file), file)) as Root;
  return String(stringifier.stringify(tree)).trim() + "\n";
}

export type MarkdownPage = {
  title: string;
  description?: string;
  content: string;
  filePath?: string;
  /** Absolute URL of the page, shown under the title when set. */
  url?: string;
};

/** A whole page: its title, description and content as Markdown. */
export async function pageToMarkdown(page: MarkdownPage, baseUrl: string): Promise<string> {
  // The page title comes from frontmatter; a leading `# Title` would repeat it.
  // MDX comments before it, such as the note on generated API pages, are dropped anyway.
  const body = page.content.replace(/^\s*(?:\{\/\*[\s\S]*?\*\/\}\s*)*#\s+[^\n]+\n/, "");
  const markdown = await mdxToMarkdown(body, { baseUrl, filePath: page.filePath });
  const head = [`# ${page.title}`];
  if (page.url) head.push(`Source: ${page.url}`);
  if (page.description) head.push(`> ${page.description}`);
  return `${head.join("\n\n")}\n\n${markdown}`;
}
