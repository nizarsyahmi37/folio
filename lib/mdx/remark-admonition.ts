import type { Blockquote, Paragraph, Root, RootContent, Text } from "mdast";
import type { ContainerDirective, LeafDirective, TextDirective } from "mdast-util-directive";
import { toString } from "mdast-util-to-string";
import { SKIP, visit } from "unist-util-visit";
import type { VFile } from "vfile";
import { jsxElement } from "./jsx";

/** GitHub alert names and `:::` directive names → `Callout` types. */
export const ADMONITION_TYPES: Record<string, string> = {
  note: "info",
  info: "info",
  tip: "tip",
  important: "important",
  warning: "warning",
  warn: "warning",
  caution: "danger",
  danger: "danger",
};

const ALERT = /^\[!(\w+)\][ \t]*(?:\r?\n|$)/;

function fromBlockquote(node: Blockquote) {
  const first = node.children[0];
  if (first?.type !== "paragraph") return null;
  const lead = first.children[0];
  if (lead?.type !== "text") return null;
  const match = ALERT.exec(lead.value);
  const type = match && ADMONITION_TYPES[match[1].toLowerCase()];
  if (!match || !type) return null;

  const rest = lead.value.slice(match[0].length);
  const paragraph: Paragraph = {
    ...first,
    children: rest ? [{ ...lead, value: rest }, ...first.children.slice(1)] : first.children.slice(1),
  };
  // `> [!NOTE]` on a line of its own leaves a soft break or nothing behind.
  const children = paragraph.children.length ? [paragraph, ...node.children.slice(1)] : node.children.slice(1);
  return jsxElement("Callout", { type }, children as RootContent[]);
}

function fromDirective(node: ContainerDirective) {
  const type = ADMONITION_TYPES[node.name.toLowerCase()];
  if (!type) return null;
  let title = node.attributes?.title ?? undefined;
  let children = node.children;
  const label = children[0];
  if (label?.type === "paragraph" && label.data?.directiveLabel) {
    title = toString(label);
    children = children.slice(1);
  }
  return jsxElement("Callout", { type, title }, children as RootContent[]);
}

/** The source text of a directive the site does not use, so `a:b` stays prose. */
function asText(node: TextDirective | LeafDirective, file: VFile): Text | Paragraph {
  const start = node.position?.start.offset;
  const end = node.position?.end.offset;
  const value =
    start !== undefined && end !== undefined
      ? String(file.value).slice(start, end)
      : `:${node.name}${toString(node)}`;
  if (node.type === "textDirective") return { type: "text", value };
  return { type: "paragraph", children: [{ type: "text", value }] };
}

/**
 * Turns GitHub alerts (`> [!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`,
 * `[!CAUTION]`) and `:::note` … `:::` directives into `<Callout>`. Needs
 * `remark-directive` before it. Other directives go back to plain text.
 */
export function remarkAdmonition() {
  return (tree: Root, file: VFile) => {
    visit(tree, (node, index, parent) => {
      if (index === undefined || !parent) return;
      let replacement: RootContent | null = null;
      if (node.type === "blockquote") replacement = fromBlockquote(node);
      else if (node.type === "containerDirective") replacement = fromDirective(node);
      else if (node.type === "textDirective" || node.type === "leafDirective") {
        replacement = asText(node, file);
      }
      if (!replacement) return;
      // Where it came from, for the editor's preview.
      replacement.position = node.position;
      parent.children.splice(index, 1, replacement as never);
      // Visit the new node's children (nested alerts, directives in text).
      return [SKIP, index];
    });
  };
}
