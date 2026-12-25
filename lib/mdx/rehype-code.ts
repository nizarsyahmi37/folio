import type { RehypeShikiOptions } from "@shikijs/rehype";
import {
  transformerMetaHighlight,
  transformerMetaWordHighlight,
  transformerNotationDiff,
  transformerNotationFocus,
  transformerNotationHighlight,
  transformerNotationWordHighlight,
} from "@shikijs/transformers";
import { rendererRich, transformerTwoslash } from "@shikijs/twoslash";
import type { ShikiTransformer } from "shiki";
import { codeThemes } from "./code-themes";

const PLAIN = new Set(["text", "txt", "plaintext", "plain"]);

/** `title="app.ts"` or `title='app.ts'` from a code block's meta string. */
export function parseCodeMeta(meta: string): { title?: string; lineNumbers: boolean } {
  const title = /(?:^|\s)title=(?:"([^"]*)"|'([^']*)'|(\S+))/.exec(meta);
  return {
    title: title ? (title[1] ?? title[2] ?? title[3]) : undefined,
    lineNumbers: /(?:^|\s)lineNumbers(?:\s|$|=)/.test(meta),
  };
}

/** Puts the language, title and line-number flag on the `<pre>` for `CodeBlock`. */
function transformerFolioMeta(): ShikiTransformer {
  return {
    name: "folio:meta",
    pre(node) {
      const raw = (this.options.meta as { __raw?: string } | undefined)?.__raw ?? "";
      const { title, lineNumbers } = parseCodeMeta(raw);
      const lang = this.options.lang;
      if (lang && !PLAIN.has(lang)) node.properties["data-language"] = lang;
      if (title) node.properties["data-title"] = title;
      if (lineNumbers) node.properties["data-line-numbers"] = "";
      // Inline color/background styles would bypass the theme CSS.
      delete node.properties.style;
    },
  };
}

export const shikiOptions: RehypeShikiOptions = {
  themes: codeThemes,
  // Colors come from CSS variables, switched by the `.dark` class.
  defaultColor: false,
  lazy: true,
  defaultLanguage: "text",
  fallbackLanguage: "text",
  transformers: [
    transformerFolioMeta(),
    transformerMetaHighlight(),
    transformerMetaWordHighlight(),
    transformerNotationDiff(),
    transformerNotationHighlight(),
    transformerNotationWordHighlight(),
    transformerNotationFocus(),
    // Type information on hover, only for blocks marked `twoslash`: it runs
    // the TypeScript compiler, so it is slow. Tokens with a popup take
    // keyboard focus, and the popup shows on focus as well as hover.
    transformerTwoslash({
      explicitTrigger: true,
      renderer: rendererRich({
        hast: {
          hoverToken: { properties: { tabindex: 0 } },
          hoverPopup: { properties: { role: "tooltip" } },
        },
      }),
    }),
  ],
};
