import type { Code, Root, RootContent } from "mdast";
import ts from "typescript";
import { visit } from "unist-util-visit";
import { jsxElement } from "./jsx";

/** Shared by every TS/JS group, so one choice applies to all. */
export const LANGUAGE_GROUP = "language";

const BLANK = "/*__folio_blank__*/";

/**
 * TypeScript with the types taken out. Blank lines, which the compiler
 * drops, are kept so both tabs read the same.
 */
export function tsToJs(source: string, jsx = false): string {
  const marked = source
    .split("\n")
    .map((line) => (line.trim() === "" ? BLANK : line))
    .join("\n");
  const { outputText } = ts.transpileModule(marked, {
    fileName: jsx ? "x.tsx" : "x.ts",
    compilerOptions: {
      target: ts.ScriptTarget.ESNext,
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.Preserve,
      verbatimModuleSyntax: false,
      removeComments: false,
    },
  });
  return outputText
    .split("\n")
    .map((line) => (line.trim() === BLANK ? "" : line))
    .join("\n")
    .replace(/^export \{\};\n?/m, "")
    .trimEnd();
}

/**
 * ```` ```ts ts2js ```` (or `tsx`) becomes a `<CodeGroup>` with a
 * TypeScript tab and the same code as JavaScript.
 */
export function remarkTsToJs() {
  return (tree: Root) => {
    visit(tree, "code", (node: Code, index, parent) => {
      if (index === undefined || !parent) return;
      if (node.lang !== "ts" && node.lang !== "tsx") return;
      const words = node.meta?.split(/\s+/) ?? [];
      if (!words.includes("ts2js")) return;
      const meta = words.filter((w) => w !== "ts2js").join(" ");
      const jsx = node.lang === "tsx";
      const blocks: Code[] = [
        { type: "code", lang: node.lang, meta: `${meta} title="TypeScript"`.trim(), value: node.value },
        {
          type: "code",
          lang: jsx ? "jsx" : "js",
          meta: `${meta.replace(/\btwoslash\b/, "")} title="JavaScript"`.trim(),
          value: tsToJs(node.value, jsx),
        },
      ];
      const group = jsxElement("CodeGroup", { groupId: LANGUAGE_GROUP }, blocks);
      // Where it came from, for the editor's preview.
      group.position = node.position;
      parent.children.splice(index, 1, group as RootContent);
    });
  };
}
