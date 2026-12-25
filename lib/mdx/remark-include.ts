import fs from "node:fs";
import path from "node:path";
import type { Code, Root, RootContent } from "mdast";
import type { MdxJsxFlowElement, MdxJsxTextElement } from "mdast-util-mdx-jsx";
import { toString } from "mdast-util-to-string";
import remarkDirective from "remark-directive";
import remarkMath from "remark-math";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { SKIP, visit } from "unist-util-visit";
import type { VFile } from "vfile";
import { attribute } from "./jsx";

declare module "vfile" {
  interface DataMap {
    /** Absolute paths of the files this page pulled in with `<include>`. */
    includes: string[];
  }
}

const parser = unified().use(remarkParse).use(remarkMdx).use(remarkDirective).use(remarkMath);

const REGION_START = /^\s*(?:\/\/|#|--|;|\/\*|<!--|\{\/\*)\s*#?region\b\s*(\S*)/;
const REGION_END = /^\s*(?:\/\/|#|--|;|\/\*|<!--|\{\/\*)\s*#?endregion\b/;

function dedent(text: string): string {
  const lines = text.split("\n");
  const indents = lines.filter((l) => l.trim()).map((l) => /^\s*/.exec(l)![0].length);
  const min = indents.length ? Math.min(...indents) : 0;
  return lines.map((l) => l.slice(min)).join("\n");
}

/**
 * The lines between `#region name` and `#endregion` comments (any comment
 * style), without the markers of nested regions. The whole file, minus
 * markers, without a name. `null` if the region does not exist.
 */
export function extractRegion(source: string, name?: string): string | null {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let depth = name ? 0 : 1;
  let found = !name;
  for (const line of lines) {
    const start = REGION_START.exec(line);
    if (start) {
      if (depth > 0) depth++;
      else if (start[1] === name) {
        depth = 1;
        found = true;
      }
      continue;
    }
    if (REGION_END.test(line)) {
      if (depth > 0) depth--;
      if (name && found && depth === 0) break;
      continue;
    }
    if (depth > 0) out.push(line);
  }
  if (!found) return null;
  return dedent(out.join("\n")).replace(/^\n+|\s+$/g, "");
}

/** `./x.ts#setup` → absolute path and region name, relative to `from`. */
export function resolveInclude(spec: string, from: string) {
  const hash = spec.lastIndexOf("#");
  const file = hash > 0 ? spec.slice(0, hash) : spec;
  const region = hash > 0 ? spec.slice(hash + 1) : undefined;
  const base = file.startsWith(".") ? path.dirname(from) : process.cwd();
  return { file: path.resolve(base, file), region };
}

function fail(file: VFile, node: MdxJsxFlowElement | MdxJsxTextElement, message: string): never {
  const error = new Error(`${file.path ?? "page"}: <include> ${message}`);
  Object.assign(error, { position: node.position });
  throw error;
}

function expand(tree: Root, from: string, file: VFile, seen: string[]) {
  visit(tree, (found, foundIndex, foundParent) => {
    if (found.type !== "mdxJsxFlowElement" && found.type !== "mdxJsxTextElement") return;
    const node = found as MdxJsxFlowElement | MdxJsxTextElement;
    if (node.name !== "include" || foundIndex === undefined || !foundParent) return;
    // `<include>…</include>` alone on a line parses as text in a paragraph:
    // replace the whole paragraph.
    let index: number = foundIndex;
    let parent = foundParent as { children: unknown[] };
    if (node.type === "mdxJsxTextElement") {
      const grand = findParent(tree, foundParent);
      if (!grand || foundParent.type !== "paragraph" || foundParent.children.length !== 1) {
        fail(file, node, "must be on a line of its own");
      }
      parent = grand.parent;
      index = grand.index;
    }
    const spec = toString(node).trim();
    if (!spec) fail(file, node, "needs a path, as in <include>./setup.mdx</include>");
    const { file: target, region } = resolveInclude(spec, from);
    if (seen.includes(target)) fail(file, node, `includes itself: ${spec}`);

    let source: string;
    try {
      source = fs.readFileSync(target, "utf8");
    } catch {
      fail(file, node, `cannot read ${spec}`);
    }
    (file.data.includes ??= []).push(target);

    const ext = path.extname(target).slice(1);
    let replacement: RootContent[];
    if ((ext === "md" || ext === "mdx") && !region) {
      // Front matter of the included file is not part of the page.
      const body = source.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "");
      const included = parser.parse(body) as Root;
      expand(included, target, file, [...seen, target]);
      replacement = included.children;
    } else {
      const text = extractRegion(source, region);
      if (text === null) fail(file, node, `cannot find region "${region}" in ${spec}`);
      const code: Code = {
        type: "code",
        lang: attribute(node as MdxJsxFlowElement, "lang") ?? (ext || null),
        meta: attribute(node as MdxJsxFlowElement, "meta") ?? null,
        value: text,
      };
      replacement = [code];
    }
    parent.children.splice(index, 1, ...replacement);
    return [SKIP, index + replacement.length];
  });
}

function findParent(tree: Root, child: unknown) {
  let result: { parent: { children: unknown[] }; index: number } | undefined;
  visit(tree, (node, index, parent) => {
    if (node === child && parent && index !== undefined) {
      result = { parent: parent as { children: unknown[] }, index };
      return false;
    }
  });
  return result;
}

/**
 * `<include>./shared/setup.mdx</include>` puts another MDX file in the page;
 * `<include>../../lib/x.ts#setup</include>` puts a file, or the `#region`
 * of one, in a code block (`lang` and `meta` attributes set those).
 * Relative paths start at the page; others at the project root. The files
 * read are listed in `file.data.includes`.
 */
export function remarkInclude() {
  return (tree: Root, file: VFile) => {
    const from = file.path ?? path.join(process.cwd(), "page.mdx");
    expand(tree, from, file, file.path ? [file.path] : []);
  };
}
