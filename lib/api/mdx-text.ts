import type { Root } from "mdast";
import remarkGfm from "remark-gfm";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import remarkStringify, { type Options } from "remark-stringify";
import { unified } from "unified";
import { visit } from "unist-util-visit";

// Text from an API description goes into generated MDX pages. MDX treats
// `{…}` as JavaScript, `<…>` as JSX and a line starting with `import` or
// `export` as a module statement, so a description could break the build or
// run code in it. These helpers write the text as Markdown that MDX reads as
// plain text.

const OPTIONS: Options = {
  bullet: "-",
  emphasis: "_",
  fences: true,
  listItemIndent: "one",
  // A line starting with import/export: its first letter becomes a character reference.
  unsafe: [
    { character: "e", atBreak: true, after: "xport\\b" },
    { character: "i", atBreak: true, after: "mport\\b" },
  ],
};

const parser = unified().use(remarkParse).use(remarkGfm);
// remark-mdx here only adds MDX's escaping rules to the output.
const writer = unified().use(remarkStringify, OPTIONS).use(remarkGfm).use(remarkMdx);

function parse(markdown: string): Root {
  const tree = parser.parse(markdown);
  // Raw HTML is shown as text, like the rendered API pages do.
  visit(tree, "html", (node) => {
    (node as { type: string }).type = "text";
  });
  return tree;
}

/** Markdown from an API description, safe to put in an MDX page. */
export function mdxBlock(markdown: string): string {
  return writer.stringify(parse(markdown)).trim();
}

/** Literal text (a title, a name): Markdown and MDX syntax in it is escaped. */
export function mdxText(value: string): string {
  const tree: Root = { type: "root", children: [{ type: "paragraph", children: [{ type: "text", value: flat(value) }] }] };
  return line(tree);
}

/** A one-line Markdown description (a list item, a table cell), safe in MDX. */
export function mdxInline(markdown: string): string {
  const tree = parse(flat(markdown));
  const phrasing = tree.children.flatMap((node) => ("children" in node && node.type === "paragraph" ? node.children : []));
  return line({ type: "root", children: [{ type: "paragraph", children: phrasing.length ? phrasing : [{ type: "text", value: flat(markdown) }] }] });
}

const flat = (value: string) => value.replace(/\s*\n\s*/g, " ").trim();
const line = (tree: Root) => writer.stringify(tree).trim().replace(/\n+/g, " ");

/** For a table cell: `|` escaped, also inside code. */
export const cell = (value: string) => value.replace(/(?<!\\)\|/g, "\\|");

/** Inline code that holds any text, including backticks. */
export function mdxCode(value: string): string {
  const code = flat(value);
  const longest = Math.max(0, ...(code.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longest + 1);
  const pad = code.startsWith("`") || code.endsWith("`") ? " " : "";
  return `${fence}${pad}${code}${pad}${fence}`;
}
