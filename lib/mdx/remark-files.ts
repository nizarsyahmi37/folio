import type { Code, Root, RootContent } from "mdast";
import { visit } from "unist-util-visit";
import { jsxElement } from "./jsx";

export type FileTreeNode = {
  name: string;
  folder: boolean;
  children: FileTreeNode[];
};

const PREFIX = /^[\s│├└─|`+\\-]*/;

/**
 * Reads a file tree written as `tree` output or plain indentation. A name
 * ending in `/`, or one with entries below it, is a folder.
 */
export function parseFileTree(source: string): FileTreeNode[] {
  const lines = source
    .split("\n")
    .map((line) => line.replace(/\s+$/, ""))
    .filter((line) => line.trim() !== "")
    .map((line) => {
      const prefix = PREFIX.exec(line)?.[0] ?? "";
      return { indent: [...prefix].length, name: line.slice(prefix.length).replace(/\s+#.*$/, "") };
    });

  // One level of nesting is the smallest indent used (4 for `tree`, often 2).
  const unit = Math.min(...lines.map((l) => l.indent).filter((n) => n > 0), Infinity);
  const roots: FileTreeNode[] = [];
  const stack: { depth: number; node: FileTreeNode }[] = [];

  for (const { indent, name } of lines) {
    const depth = unit === Infinity ? 0 : Math.round(indent / unit);
    const node: FileTreeNode = {
      name: name.replace(/\/$/, ""),
      folder: name.endsWith("/"),
      children: [],
    };
    while (stack.length && stack[stack.length - 1].depth >= depth) stack.pop();
    const parent = stack[stack.length - 1]?.node;
    if (parent) {
      parent.folder = true;
      parent.children.push(node);
    } else {
      roots.push(node);
    }
    stack.push({ depth, node });
  }
  return roots;
}

function toJsx(node: FileTreeNode): RootContent {
  if (!node.folder) return jsxElement("File", { name: node.name });
  return jsxElement("Folder", { name: node.name, defaultOpen: true }, node.children.map(toJsx));
}

/** Turns ```` ```files ```` code blocks into a `<Files>` tree. */
export function remarkFiles() {
  return (tree: Root) => {
    visit(tree, "code", (node: Code, index, parent) => {
      if (node.lang !== "files" || index === undefined || !parent) return;
      const files = jsxElement("Files", {}, parseFileTree(node.value).map(toJsx));
      // Where it came from, for the editor's preview.
      files.position = node.position;
      parent.children.splice(index, 1, files as RootContent);
    });
  };
}
