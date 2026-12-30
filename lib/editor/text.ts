import { parseDocument, stringify } from "yaml";

// Text changes the editor (components/editor) makes to a page's source.
// Each returns the range to replace, so the textarea keeps its undo
// history, and touches nothing else: what you didn't change is saved
// byte for byte.

/** Replace `text.slice(start, end)` with `insert`, then select `select` (offsets in the result). */
export type Edit = { start: number; end: number; insert: string; select: [number, number] };

export type Format =
  | "bold"
  | "italic"
  | "code"
  | "link"
  | "heading2"
  | "heading3"
  | "bulleted"
  | "numbered"
  | "quote"
  | "codeBlock"
  | "table";

const WRAP: Partial<Record<Format, [string, string, string]>> = {
  bold: ["**", "**", "bold text"],
  italic: ["_", "_", "italic text"],
  code: ["`", "`", "code"],
};

const PREFIX: Partial<Record<Format, string>> = {
  heading2: "## ",
  heading3: "### ",
  bulleted: "- ",
  numbered: "1. ",
  quote: "> ",
};

/** The start of the line `offset` is on, and the end of the line `end` is on. */
function lineBounds(text: string, start: number, end: number): [number, number] {
  const from = text.lastIndexOf("\n", start - 1) + 1;
  const next = text.indexOf("\n", end);
  return [from, next === -1 ? text.length : next];
}

/** A blank line before and after `block`, unless the text already has one there. */
function asBlock(text: string, start: number, end: number, block: string): Edit {
  const before = text.slice(0, start);
  const after = text.slice(end);
  const lead = before === "" || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const trail = after === "" || after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n";
  const insert = `${lead}${block}${trail}`;
  return { start, end, insert, select: [start + lead.length, start + lead.length + block.length] };
}

/** The change a toolbar button makes to the selection `start`–`end`. */
export function format(text: string, start: number, end: number, kind: Format, extra: { url?: string } = {}): Edit {

  const wrap = WRAP[kind];
  if (wrap) {
    // Leave the spaces and line breaks around a selection outside the marks.
    while (start < end && /\s/.test(text[start])) start++;
    while (end > start && /\s/.test(text[end - 1])) end--;
    const selected = text.slice(start, end);
    const [open, close, placeholder] = wrap;
    // Already wrapped: unwrap.
    if (text.slice(start - open.length, start) === open && text.slice(end, end + close.length) === close) {
      const from = start - open.length;
      return { start: from, end: end + close.length, insert: selected, select: [from, from + selected.length] };
    }
    const inner = selected || placeholder;
    const insert = `${open}${inner}${close}`;
    return { start, end, insert, select: [start + open.length, start + open.length + inner.length] };
  }

  const selected = text.slice(start, end);
  if (kind === "link") {
    const label = selected || "link text";
    const url = extra.url ?? "https://";
    const insert = `[${label}](${url})`;
    // Select the URL when there was text, the text when there wasn't.
    const at = selected ? start + label.length + 3 : start + 1;
    return { start, end, insert, select: selected ? [at, at + url.length] : [at, at + label.length] };
  }

  const prefix = PREFIX[kind];
  if (prefix) {
    const [from, to] = lineBounds(text, start, end);
    const lines = text.slice(from, to).split("\n");
    const marker = /^(#{1,6} |[-*+] |\d+\. |> )/;
    const all = lines.every((line) => line.startsWith(prefix) || (kind === "numbered" && /^\d+\. /.test(line)));
    const changed = lines.map((line, i) => {
      if (all) return line.replace(marker, "");
      const bare = line.replace(marker, "");
      return `${kind === "numbered" ? `${i + 1}. ` : prefix}${bare}`;
    });
    const insert = changed.join("\n");
    return { start: from, end: to, insert, select: [from + insert.length, from + insert.length] };
  }

  if (kind === "codeBlock") {
    const body = selected || "code";
    const block = `\`\`\`ts\n${body}\n\`\`\``;
    const edit = asBlock(text, start, end, block);
    const at = edit.select[0] + 6;
    return { ...edit, select: [at, at + body.length] };
  }

  // table
  const block = "| Column | Column |\n| --- | --- |\n| Cell | Cell |";
  const edit = asBlock(text, start, end, block);
  return { ...edit, select: [edit.select[0] + 2, edit.select[0] + 8] };
}

/** A block (a component, an image) on its own lines at the cursor. */
export function insertBlock(text: string, start: number, end: number, block: string): Edit {
  return asBlock(text, start, end, block);
}

/** Markdown for an image; empty `alt` marks it as decorative. */
export function imageMarkdown(src: string, alt: string): string {
  return `![${alt.replace(/[[\]]/g, "")}](${src.replace(/\s/g, "%20")})`;
}

/** Components the editor can insert, with a starting example of each. */
export const SNIPPETS: { name: string; label: string; source: string }[] = [
  { name: "callout", label: "Callout", source: '<Callout type="info">Something the reader should know.</Callout>' },
  { name: "steps", label: "Steps", source: "<Steps>\n\n## First step\n\nWhat to do.\n\n## Second step\n\nWhat to do next.\n\n</Steps>" },
  {
    name: "tabs",
    label: "Tabs",
    source: '<Tabs items={["First", "Second"]}>\n  <Tab value="First">First tab.</Tab>\n  <Tab value="Second">Second tab.</Tab>\n</Tabs>',
  },
  {
    name: "cards",
    label: "Cards",
    source: '<Cards>\n  <Card title="Title" href="/docs">\n    What the reader finds there.\n  </Card>\n</Cards>',
  },
  {
    name: "accordions",
    label: "Accordions",
    source: '<Accordions>\n  <Accordion title="A question?">The answer.</Accordion>\n</Accordions>',
  },
  {
    name: "files",
    label: "Files",
    source: '<Files>\n  <Folder name="app" defaultOpen>\n    <File name="page.tsx" />\n  </Folder>\n</Files>',
  },
  {
    name: "diagram",
    label: "Diagram",
    source: "```mermaid\nflowchart LR\n  accTitle: What the diagram shows\n  accDescr: The same, in a sentence or two.\n  A --> B\n```",
  },
];

/** Where the frontmatter block is: `[start, end)` of its YAML, or null without one. */
function frontmatterRange(source: string): { open: number; yaml: [number, number]; close: number } | null {
  const bom = source.charCodeAt(0) === 0xfeff ? 1 : 0;
  const open = /^---[^\S\r\n]*(?:ya?ml)?[^\S\r\n]*\r?\n/i.exec(source.slice(bom));
  if (!open) return null;
  const yamlStart = bom + open[0].length;
  const close = /^(?:---|\.\.\.)[^\S\r\n]*(?:\r?\n|$)/m.exec(source.slice(yamlStart));
  if (!close) return null;
  const yamlEnd = yamlStart + close.index;
  return { open: bom, yaml: [yamlStart, yamlEnd], close: yamlEnd + close[0].length };
}

/** The frontmatter fields the editor's form shows, read from the source; null when the YAML is invalid. */
export function readFields(source: string): Record<string, unknown> | null {
  const range = frontmatterRange(source);
  if (!range) return {};
  const doc = parseDocument(source.slice(...range.yaml));
  if (doc.errors.length) return null;
  const data = doc.toJS();
  return data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
}

/**
 * Sets one top-level frontmatter field and leaves every other line as it
 * was. An empty string, `false` or `undefined` removes the field.
 */
export function setField(source: string, key: string, value: string | boolean | undefined): Edit {
  const remove = value === undefined || value === "" || value === false;
  const line = remove ? "" : `${key}: ${stringify(value, { lineWidth: 0 }).trimEnd()}\n`;
  const range = frontmatterRange(source);
  if (!range) {
    if (remove) return { start: 0, end: 0, insert: "", select: [0, 0] };
    const insert = `---\n${line}---\n\n`;
    return { start: 0, end: 0, insert, select: [insert.length, insert.length] };
  }
  const [from, to] = range.yaml;
  const yaml = source.slice(from, to);
  // The field's line and any indented lines that continue it.
  const field = new RegExp(`^${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^\\S\\r\\n]*:.*(?:\\r?\\n|$)(?:[^\\S\\r\\n]+.*(?:\\r?\\n|$)|\\r?\\n(?=[^\\S\\r\\n]))*`, "m");
  const found = field.exec(yaml);
  if (found) {
    const start = from + found.index;
    const end = start + found[0].length;
    // The last line of the block may have had no newline.
    const insert = line && !found[0].endsWith("\n") ? line.trimEnd() : line;
    return { start, end, insert, select: [start + insert.length, start + insert.length] };
  }
  if (remove) return { start: to, end: to, insert: "", select: [to, to] };
  const insert = yaml === "" || yaml.endsWith("\n") ? line : `\n${line.trimEnd()}\n`;
  return { start: to, end: to, insert, select: [to + insert.length, to + insert.length] };
}

/** Lines before the page's content starts (the frontmatter), to turn content lines into file lines. */
export function contentLineOffset(source: string): number {
  const range = frontmatterRange(source);
  if (!range) return 0;
  return source.slice(0, range.close).split("\n").length - 1;
}

/** The offset where 1-based `line` starts. */
export function offsetOfLine(text: string, line: number): number {
  let offset = 0;
  for (let i = 1; i < line; i++) {
    const next = text.indexOf("\n", offset);
    if (next === -1) return text.length;
    offset = next + 1;
  }
  return offset;
}

/** The 1-based line and column of `offset`. */
export function lineAndColumn(text: string, offset: number): { line: number; column: number } {
  const before = text.slice(0, offset);
  const line = before.split("\n").length;
  return { line, column: offset - before.lastIndexOf("\n") };
}

/** Applies an edit to a string (what the textarea does). */
export function applyEdit(text: string, edit: Edit): string {
  return text.slice(0, edit.start) + edit.insert + text.slice(edit.end);
}
