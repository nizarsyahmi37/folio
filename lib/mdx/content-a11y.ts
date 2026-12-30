import type { Heading, Link, Root } from "mdast";
import type { MdxJsxFlowElement, MdxJsxTextElement } from "mdast-util-mdx-jsx";
import { toString } from "mdast-util-to-string";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { VFile } from "vfile";
import { remarkPlugins } from "./pipeline";

/**
 * Accessibility checks for what authors write (ATAG 2.0 part B): the parts
 * of WCAG that depend on a page's text rather than on Folio's components.
 * `npm run check:content` runs them before every build, and each problem
 * says how to fix it.
 *
 * An error fails the build. A warning is printed and the build goes on:
 * it is something only a person can judge.
 *
 * To accept one on purpose, put `{/* a11y-ignore rule-id *\/}` on the line
 * before it, or list the rule in the page's frontmatter: `a11yIgnore: [rule-id]`.
 */

export type ContentProblem = {
  rule: string;
  level: "error" | "warning";
  line?: number;
  message: string;
  /** What to do about it. */
  fix: string;
  /** The WCAG success criterion it is about. */
  wcag: string;
};

/** Link text that says nothing about where the link goes (2.4.4, 2.4.9). */
const VAGUE_LINK_TEXT = new Set([
  "click here",
  "here",
  "click",
  "link",
  "this",
  "this link",
  "this page",
  "read more",
  "more",
  "learn more",
  "see more",
  "continue",
  "go",
  "details",
]);

type Jsx = MdxJsxFlowElement | MdxJsxTextElement;

function attribute(node: Jsx, name: string): string | true | undefined {
  for (const attr of node.attributes) {
    if (attr.type !== "mdxJsxAttribute" || attr.name !== name) continue;
    if (attr.value === null || attr.value === undefined) return true;
    if (typeof attr.value === "string") return attr.value;
    // An expression such as level={4}: its source text.
    return typeof attr.value.value === "string" && attr.value.value.trim() ? attr.value.value.trim() : true;
  }
  return undefined;
}

function hasChild(node: Jsx, name: string, test: (child: Jsx) => boolean = () => true): boolean {
  let found = false;
  visit(node, (child) => {
    if (child === node) return;
    if ((child.type === "mdxJsxFlowElement" || child.type === "mdxJsxTextElement") && (child as Jsx).name === name && test(child as Jsx)) {
      found = true;
    }
  });
  return found;
}

/** Lines whose problems are accepted, from `{/* a11y-ignore rule *\/}` comments. */
function ignoredLines(source: string): Map<number, Set<string>> {
  const ignored = new Map<number, Set<string>>();
  source.split("\n").forEach((text, index) => {
    const match = text.match(/a11y-ignore\s+([\w\s,-]+?)\s*\*\//);
    if (!match) return;
    const rules = new Set(match[1].split(/[\s,]+/).filter(Boolean));
    // The comment's own line and the next one.
    for (const line of [index + 1, index + 2]) ignored.set(line, new Set([...(ignored.get(line) ?? []), ...rules]));
  });
  return ignored;
}

export function checkContent(source: string, path?: string, options: { ignore?: string[] } = {}): ContentProblem[] {
  const processor = unified().use(remarkParse).use(remarkMdx).use(remarkPlugins);
  const file = new VFile({ value: source, path });
  const tree = processor.runSync(processor.parse(file), file) as Root;
  const problems: ContentProblem[] = [];
  const add = (problem: ContentProblem) => problems.push(problem);

  // 1.3.1, 2.4.6, 2.4.10: one page title, and no skipped heading levels.
  let previous = 0;
  let h1s = 0;
  visit(tree, (any) => {
    if ((any.type === "mdxJsxFlowElement" || any.type === "mdxJsxTextElement") && (any as Jsx).name === "Accordion") {
      const level = Number(attribute(any as Jsx, "level") ?? 3);
      if (previous && level > previous + 1) {
        add({ rule: "heading-order", level: "error", line: any.position?.start.line, wcag: "1.3.1", message: `an accordion title at level ${level} follows level ${previous}`, fix: `Set level={${previous + 1}}, or leave level out to have it chosen for you.` });
      }
      return;
    }
    if (any.type !== "heading") return;
    const node = any as Heading;
    const line = node.position?.start.line;
    const text = toString(node).trim();
    if (node.depth === 1) h1s++;
    if (node.depth === 1 && h1s > 1) {
      add({ rule: "single-h1", level: "error", line, wcag: "1.3.1", message: `a second level-1 heading ("${text}")`, fix: "Use `##` for sections; `#` is the page title." });
    }
    if (previous && node.depth > previous + 1) {
      add({
        rule: "heading-order",
        level: "error",
        line,
        wcag: "1.3.1",
        message: `heading level ${node.depth} ("${text}") follows level ${previous}`,
        fix: `Use ${"#".repeat(previous + 1)} here, so screen reader users don't think a section is missing.`,
      });
    }
    if (!text) add({ rule: "empty-heading", level: "error", line, wcag: "2.4.6", message: "a heading with no text", fix: "Give it text, or remove it." });
    previous = node.depth;
  });

  // 1.1.1: images need a text alternative; "" only for decoration.
  visit(tree, "image", (node) => {
    if (!node.alt?.trim()) {
      add({
        rule: "image-alt",
        level: "error",
        line: node.position?.start.line,
        wcag: "1.1.1",
        message: `image ${node.url} has no alt text`,
        fix: 'Describe what it shows: `![A chart of build times](…)`. For a purely decorative image, use `<img src="…" alt="" />`.',
      });
    }
  });

  // 2.4.4, 2.4.9: link text says where it goes.
  visit(tree, "link", (node: Link) => {
    const text = toString(node).trim();
    const line = node.position?.start.line;
    const hasImageAlt = node.children.some((child) => child.type === "image" && child.alt?.trim());
    if (!text && !hasImageAlt) {
      add({ rule: "link-text", level: "error", line, wcag: "2.4.4", message: `a link to ${node.url} has no text`, fix: "Put words inside the brackets: `[Install the CLI](…)`." });
    } else if (VAGUE_LINK_TEXT.has(text.toLowerCase().replace(/[.:!…]+$/, ""))) {
      add({
        rule: "link-text",
        level: "error",
        line,
        wcag: "2.4.9",
        message: `link text "${text}" doesn't say where it goes`,
        fix: "Name the destination: `[Read the deployment guide](…)` rather than `[click here](…)`.",
      });
    } else if (/^(https?:\/\/|www\.)\S+$/.test(text) && text.length > 40) {
      add({ rule: "link-text", level: "warning", line, wcag: "2.4.9", message: `link text is a long URL (${text.slice(0, 40)}…)`, fix: "Screen readers read URLs letter by letter; name the page instead." });
    }
  });

  // 1.3.1: every column has a header.
  visit(tree, "table", (node) => {
    const header = node.children[0];
    if (header?.children.some((cell) => !toString(cell).trim())) {
      add({ rule: "table-headers", level: "error", line: node.position?.start.line, wcag: "1.3.1", message: "a table with an empty header cell", fix: "Name every column, e.g. `| Option | What it does |`." });
    }
  });

  visit(tree, (node) => {
    if (node.type !== "mdxJsxFlowElement" && node.type !== "mdxJsxTextElement") return;
    const el = node as Jsx;
    const line = el.position?.start.line;
    const name = el.name ?? "";

    if ((name === "img" || name === "FolioImage" || name === "Image") && attribute(el, "alt") === undefined) {
      add({ rule: "image-alt", level: "error", line, wcag: "1.1.1", message: `<${name}> has no alt`, fix: 'Add `alt="what it shows"`, or `alt=""` if it is purely decorative.' });
    }

    if (name === "iframe" && !attribute(el, "title")) {
      add({ rule: "frame-title", level: "error", line, wcag: "4.1.2", message: "<iframe> has no title", fix: 'Add `title="…"` saying what the frame holds.' });
    }

    if (name === "video" || name === "FolioVideo") {
      const captions = name === "video" ? hasChild(el, "track", (t) => ["captions", "subtitles"].includes(String(attribute(t, "kind")))) : attribute(el, "captionsSrc") !== undefined;
      if (!captions) {
        add({
          rule: "media-captions",
          level: "error",
          line,
          wcag: "1.2.2",
          message: "a video without captions",
          fix: name === "video" ? 'Add `<track kind="captions" src="….vtt" srcLang="en" />`.' : 'Add `captionsSrc="….vtt"`. A silent video can say so: `{/* a11y-ignore media-captions */}`.',
        });
      }
      if (name === "FolioVideo" && attribute(el, "transcript") === undefined) {
        add({ rule: "media-transcript", level: "warning", line, wcag: "1.2.8", message: "a video without a transcript", fix: "Add `transcript={…}` with what is said and shown, for readers who can't watch it (AAA)." });
      }
    }

    if (name === "audio" && attribute(el, "aria-describedby") === undefined) {
      add({ rule: "media-transcript", level: "warning", line, wcag: "1.2.1", message: "audio without a transcript", fix: "Put a transcript next to it and point to it with `aria-describedby`." });
    }

    if (name === "table" && !hasChild(el, "th")) {
      add({ rule: "table-headers", level: "error", line, wcag: "1.3.1", message: "a <table> with no header cells", fix: "Use `<th>` for the header row, or write the table in Markdown, which always has one." });
    }
  });

  // 1.1.1: diagrams are images; say what they show next to them. Folio's
  // plugins have turned ```mermaid blocks into <Mermaid chart="…" /> by now.
  visit(tree, (node) => {
    const chart =
      node.type === "code" && (node as { lang?: string }).lang === "mermaid"
        ? (node as { value: string }).value
        : (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") && (node as Jsx).name === "Mermaid"
          ? attribute(node as Jsx, "chart")
          : undefined;
    if (typeof chart !== "string") return;
    if (/^\s*accTitle\s*:/m.test(chart) && /^\s*accDescr\b/m.test(chart)) return;
    add({
      rule: "diagram-text",
      level: "warning",
      line: node.position?.start.line,
      wcag: "1.1.1",
      message: "a diagram without a title and description",
      fix: "Add `accTitle: …` and `accDescr: …` lines inside it, and explain it in the text around it.",
    });
  });

  // 1.3.3: instructions that rely on where or what color something is.
  const sensory = /\b(click|press|tap|select|choose|use) the (red|green|blue|yellow|orange|round|square|big|small) (button|link|icon|box)\b|\b(the|a) (button|link|box|panel) (on|to) the (left|right)\b/i;
  visit(tree, "paragraph", (node) => {
    const text = toString(node);
    const match = text.match(sensory);
    if (match) {
      add({ rule: "sensory", level: "warning", line: node.position?.start.line, wcag: "1.3.3", message: `"${match[0]}" relies on color, shape or position`, fix: "Name the control as well, e.g. “the Save button”." });
    }
  });

  const ignored = ignoredLines(source);
  const ignoreAll = new Set(options.ignore ?? []);
  return problems.filter((p) => !ignoreAll.has(p.rule) && !(p.line && ignored.get(p.line)?.has(p.rule)));
}
