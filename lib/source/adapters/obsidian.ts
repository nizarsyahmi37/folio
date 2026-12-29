import fs from "node:fs";
import path from "node:path";
import type { Blockquote, Paragraph, PhrasingContent, Root, RootContent, Text } from "mdast";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { SKIP, visit } from "unist-util-visit";
import { splitFrontmatter } from "@/lib/frontmatter";
import { jsxElement } from "@/lib/mdx/jsx";
import { relativeTo, slugify, uniqueNames, writePage } from "./markdown";
import type { PulledFile, PullContext } from "./types";

/**
 * An Obsidian vault on disk. Notes become pages, folders sections, and
 * Obsidian's own syntax its Folio form: `[[wikilinks]]` links, `![[embeds]]`
 * images or the embedded note's text, `> [!note]` callouts callouts,
 * `==highlights==` highlights. `%%comments%%` are removed.
 */
export type ObsidianOptions = {
  /** The vault folder, relative to the project. */
  vault: string;
  /** Folders and notes to leave out, relative to the vault: `["Templates", "Private"]`. */
  exclude?: string[];
  /** The note shown at /docs, by name. Default: `index`, `Home` or `README` at the top of the vault. */
  home?: string;
};

const IMAGE = /\.(png|jpe?g|gif|webp|avif|svg)$/i;
const NOTE = /\.md$/i;
const MAX_EMBED_DEPTH = 5;

/** Obsidian callout types → Folio callout types. */
const CALLOUTS: Record<string, string> = {
  note: "note", info: "info", todo: "info", abstract: "info", summary: "info", tldr: "info",
  tip: "tip", hint: "tip", important: "important", success: "tip", check: "tip", done: "tip",
  question: "info", help: "info", faq: "info", example: "info", quote: "note", cite: "note",
  warning: "warning", caution: "warning", attention: "warning",
  failure: "danger", fail: "danger", missing: "danger", danger: "danger", error: "danger", bug: "danger",
};

type Note = { source: string; name: string; file: string; href: string; title: string };

const parser = unified().use(remarkParse).use(remarkGfm).use(remarkMath);
const WIKILINK = /(!?)\[\[([^\]\n]+?)\]\]|==([^=\n]+)==/g;

function walk(root: string, exclude: string[], dir = "", out: string[] = []): string[] {
  for (const entry of fs.readdirSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ root, dir), { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const rel = dir ? `${dir}/${entry.name}` : entry.name;
    if (exclude.some((ex) => rel === ex || rel.startsWith(`${ex}/`) || rel === `${ex}.md`)) continue;
    if (entry.isDirectory()) walk(root, exclude, rel, out);
    else if (entry.isFile()) out.push(rel);
  }
  return out;
}

/** Where a note or folder goes: every segment slugged, names unique per folder. */
function planPaths(notes: string[], home: string | undefined) {
  const unique = uniqueNames();
  const folders = new Map<string, string>([["", ""]]);
  const folderSlug = (dir: string): string => {
    const known = folders.get(dir);
    if (known !== undefined) return known;
    const parent = folderSlug(path.posix.dirname(dir) === "." ? "" : path.posix.dirname(dir));
    const slug = [parent, unique(parent, slugify(path.posix.basename(dir)))].filter(Boolean).join("/");
    folders.set(dir, slug);
    return slug;
  };
  const dirs = new Set(notes.map((n) => path.posix.dirname(n)).filter((d) => d !== "."));
  // Folders first, so a note named like its folder can become its index.
  for (const dir of [...dirs].sort()) folderSlug(dir);

  const placed = new Map<string, { file: string; href: string }>();
  for (const note of notes) {
    const dir = path.posix.dirname(note) === "." ? "" : path.posix.dirname(note);
    const name = path.posix.basename(note).replace(NOTE, "");
    const folder = folderSlug(dir);
    let file: string;
    if (dir === "" && home !== undefined && name.toLowerCase() === home.toLowerCase()) file = "index.mdx";
    // A "folder note" (Guides/Guides.md) is the folder's own page.
    else if (dir && name.toLowerCase() === path.posix.basename(dir).toLowerCase()) file = `${folder}/index.mdx`;
    else file = [folder, `${unique(folder, slugify(name))}.mdx`].filter(Boolean).join("/");
    const slug = file.replace(/(^|\/)index\.mdx$/, "").replace(/\.mdx$/, "");
    placed.set(note, { file, href: `/docs${slug ? `/${slug}` : ""}` });
  }
  return { placed, folders };
}

/** Finds a note the way Obsidian does: by path, else by name, nearest folder first. */
function resolver(notes: Note[]) {
  const byPath = new Map(notes.map((n) => [n.source.replace(NOTE, "").toLowerCase(), n]));
  const byName = new Map<string, Note[]>();
  for (const note of notes) {
    const key = note.name.toLowerCase();
    byName.set(key, [...(byName.get(key) ?? []), note]);
  }
  return (target: string, from: Note): Note | undefined => {
    const clean = decodeURI(target).replace(NOTE, "").replace(/^\.\//, "").toLowerCase();
    const relative = path.posix.normalize(path.posix.join(path.posix.dirname(from.source), clean)).toLowerCase();
    const found = byPath.get(relative) ?? byPath.get(clean);
    if (found) return found;
    const candidates = byName.get(path.posix.basename(clean)) ?? [];
    const dir = path.posix.dirname(from.source);
    return candidates.find((n) => path.posix.dirname(n.source) === dir) ?? [...candidates].sort((a, b) => a.source.length - b.source.length)[0];
  };
}

/** The part of a note under a heading, up to the next heading as high. */
function section(tree: Root, heading: string): RootContent[] {
  const start = tree.children.findIndex((n) => n.type === "heading" && slugify(textOf(n)) === slugify(heading));
  if (start === -1) return [];
  const depth = (tree.children[start] as { depth: number }).depth;
  const end = tree.children.findIndex((n, i) => i > start && n.type === "heading" && n.depth <= depth);
  return tree.children.slice(start, end === -1 ? undefined : end);
}

function textOf(node: unknown): string {
  const n = node as { value?: string; children?: unknown[] };
  return n.value ?? (n.children ?? []).map(textOf).join("");
}

/** `> [!tip]- Title` → a callout (an accordion when it folds). */
function callout(node: Blockquote): RootContent | null {
  const first = node.children[0];
  if (first?.type !== "paragraph" || first.children[0]?.type !== "text") return null;
  const lead = first.children[0];
  const match = /^\[!([\w-]+)\]([+-]?)[^\S\n]*([^\n]*)(\n|$)/.exec(lead.value);
  if (!match) return null;
  const type = CALLOUTS[match[1].toLowerCase()] ?? "note";
  const rest = lead.value.slice(match[0].length);
  // The title is the rest of the first line.
  const titleNodes: PhrasingContent[] = [];
  let body = first.children.slice(1);
  if (!match[4] && match[3] !== undefined) {
    const breakAt = body.findIndex((n) => n.type === "break" || (n.type === "text" && n.value.includes("\n")));
    const line = breakAt === -1 ? body : body.slice(0, breakAt);
    titleNodes.push(...line);
    body = breakAt === -1 ? [] : body.slice(breakAt);
    if (body[0]?.type === "break") body = body.slice(1);
    else if (body[0]?.type === "text") body = [{ ...body[0], value: body[0].value.slice(body[0].value.indexOf("\n") + 1) }, ...body.slice(1)];
  }
  const title = (match[3] + titleNodes.map(textOf).join("")).trim();
  const paragraph: Paragraph = { type: "paragraph", children: [...(rest ? [{ type: "text", value: rest } as Text] : []), ...body] };
  const children = [...(paragraph.children.some((c) => textOf(c).trim() || c.type !== "text") ? [paragraph] : []), ...node.children.slice(1)];
  if (match[2]) {
    return jsxElement("Accordions", {}, [jsxElement("Accordion", { title: title || match[1] }, children)]);
  }
  return { type: "containerDirective", name: type, attributes: title ? { title } : {}, children } as RootContent;
}

export async function pullObsidian(options: ObsidianOptions, ctx: PullContext): Promise<PulledFile[]> {
  const root = path.resolve(/*turbopackIgnore: true*/ process.cwd(), options.vault);
  if (!fs.existsSync(/*turbopackIgnore: true*/ root)) throw new Error(`obsidian: no vault at ${options.vault}`);
  const files = walk(root, options.exclude ?? []);
  const noteFiles = files.filter((f) => NOTE.test(f));
  const top = noteFiles.filter((f) => !f.includes("/")).map((f) => f.replace(NOTE, ""));
  const home = options.home ?? top.find((n) => ["index", "home", "readme"].includes(n.toLowerCase()));
  const { placed, folders } = planPaths(noteFiles, home);

  const notes: Note[] = noteFiles.map((source) => {
    const name = path.posix.basename(source).replace(NOTE, "");
    return { source, name, title: name, ...placed.get(source)! };
  });
  const find = resolver(notes);

  // Attachments keep their folder and get a URL-friendly name.
  const unique = uniqueNames();
  const attachments = new Map<string, string>();
  const byAttachmentName = new Map<string, string>();
  for (const file of files.filter((f) => IMAGE.test(f))) {
    const dir = path.posix.dirname(file) === "." ? "" : path.posix.dirname(file);
    const folder = folders.get(dir) ?? [dir.split("/").map(slugify).join("/")].filter(Boolean).join("/");
    const ext = path.posix.extname(file).toLowerCase();
    const target = [folder, `${unique(`${folder}#files`, slugify(path.posix.basename(file, path.posix.extname(file))))}${ext}`].filter(Boolean).join("/");
    attachments.set(file, target);
    if (!byAttachmentName.has(path.posix.basename(file).toLowerCase())) byAttachmentName.set(path.posix.basename(file).toLowerCase(), file);
  }
  const findAttachment = (target: string, from: Note) => {
    const clean = decodeURI(target).replace(/^\.\//, "");
    const relative = path.posix.normalize(path.posix.join(path.posix.dirname(from.source), clean));
    const source = attachments.has(relative) ? relative : attachments.has(clean) ? clean : byAttachmentName.get(path.posix.basename(clean).toLowerCase());
    return source ? attachments.get(source) : undefined;
  };

  const parsed = new Map<string, { data: Record<string, unknown>; tree: Root }>();
  const parse = (note: Note) => {
    let entry = parsed.get(note.source);
    if (!entry) {
      const raw = fs.readFileSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ root, note.source), "utf8");
      const { data, content } = splitFrontmatter(raw, path.join(/*turbopackIgnore: true*/ options.vault, note.source));
      entry = { data, tree: parser.parse(content.replace(/%%[\s\S]*?%%/g, "")) as Root };
      parsed.set(note.source, entry);
    }
    return entry;
  };

  /** Obsidian's syntax in a note's tree → Folio's, links relative to `page`. */
  const convert = (tree: Root, note: Note, page: Note, depth: number): Root => {
    const copy = structuredClone(tree);
    visit(copy, "html", (node) => {
      (node as { type: string }).type = "text";
    });
    visit(copy, "blockquote", (node, index, parent) => {
      const replacement = callout(node);
      if (!replacement || index === undefined || !parent) return;
      parent.children.splice(index, 1, replacement as never);
      return [SKIP, index];
    });
    visit(copy, "link", (node) => {
      if (/^[a-z][a-z\d+.-]*:|^#|^\//i.test(node.url)) return;
      const [target, hash] = node.url.split("#");
      const linked = NOTE.test(target) || !path.posix.extname(target) ? find(target, note) : undefined;
      if (linked) node.url = linked.href + (hash ? `#${slugify(decodeURI(hash))}` : "");
    });
    visit(copy, "image", (node) => {
      if (/^[a-z][a-z\d+.-]*:|^\//i.test(node.url)) return;
      const file = findAttachment(node.url, note);
      if (file) node.url = relativeTo(page.file, file);
    });
    // A paragraph that is only `![[Note]]` becomes the note's text.
    visit(copy, "paragraph", (node, index, parent) => {
      if (index === undefined || !parent || node.children.length !== 1 || node.children[0].type !== "text") return;
      const match = /^!\[\[([^\]|#]+)(?:#([^\]|]+))?(?:\|[^\]]*)?\]\]$/.exec(node.children[0].value.trim());
      if (!match || IMAGE.test(match[1])) return;
      const embedded = find(match[1], note);
      if (!embedded || depth >= MAX_EMBED_DEPTH || embedded === note) return;
      const tree = convert(parse(embedded).tree, embedded, page, depth + 1);
      const content = match[2] && !match[2].startsWith("^") ? section(tree, match[2]) : tree.children;
      parent.children.splice(index, 1, ...(content as never[]));
      return [SKIP, index + content.length];
    });
    visit(copy, "text", (node, index, parent) => {
      if (index === undefined || !parent || parent.type === "link" || parent.type === "linkReference") return;
      if (!/\[\[|==/.test(node.value)) return;
      const out: PhrasingContent[] = [];
      let last = 0;
      for (const match of node.value.matchAll(WIKILINK)) {
        if (match.index > last) out.push({ type: "text", value: node.value.slice(last, match.index) });
        last = match.index + match[0].length;
        if (match[3] !== undefined) {
          out.push({ type: "mdxJsxTextElement", name: "mark", attributes: [], children: [{ type: "text", value: match[3] }] } as PhrasingContent);
          continue;
        }
        const [ref, alias] = match[2].split("|");
        const [target, hash] = ref.split("#");
        if (match[1] && IMAGE.test(target)) {
          const file = findAttachment(target.trim(), note);
          out.push(file ? { type: "image", url: relativeTo(page.file, file), alt: /^\d+(x\d+)?$/.test(alias ?? "") ? target.trim() : (alias ?? target).trim() } : { type: "text", value: match[0] });
          continue;
        }
        const linked = target.trim() ? find(target.trim(), note) : note;
        const label = (alias ?? (hash && !target.trim() ? hash : ref.replace("#", " › "))).trim();
        const anchor = hash && !hash.startsWith("^") ? `#${slugify(hash)}` : "";
        out.push(linked ? { type: "link", url: (linked === page && anchor ? "" : linked.href) + anchor, children: [{ type: "text", value: label }] } : { type: "text", value: label });
      }
      if (last < node.value.length) out.push({ type: "text", value: node.value.slice(last) });
      parent.children.splice(index, 1, ...(out as never[]));
      return [SKIP, index + out.length];
    });
    return copy;
  };

  const pulled: PulledFile[] = [];
  for (const note of notes) {
    const { data, tree } = parse(note);
    const body = convert(tree, note, note, 0);
    const frontmatter: Record<string, unknown> = { title: note.title, ...data };
    // Obsidian's tags make good search keywords.
    if (!frontmatter.keywords && Array.isArray(data.tags) && data.tags.every((t) => typeof t === "string")) frontmatter.keywords = data.tags;
    const modified = fs.statSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ root, note.source)).mtime.toISOString();
    pulled.push({ path: note.file, text: writePage(frontmatter, body), lastModified: modified });
  }
  if (!notes.some((n) => n.file === "index.mdx")) {
    const list: RootContent = {
      type: "list",
      spread: false,
      children: notes
        .filter((n) => !n.source.includes("/"))
        .map((n) => ({ type: "listItem", spread: false, children: [{ type: "paragraph", children: [{ type: "link", url: n.href, children: [{ type: "text", value: n.title }] }] }] })),
    };
    pulled.push({ path: "index.mdx", text: writePage({ title: path.basename(root) }, { type: "root", children: [list] }) });
  }
  // Folder titles as they are named in the vault.
  const metas = new Map<string, Record<string, { title: string }>>();
  for (const [dir, slug] of folders) {
    if (!dir) continue;
    const parent = slug.split("/").slice(0, -1).join("/");
    const meta = metas.get(parent) ?? {};
    meta[slug.split("/").pop()!] = { title: path.posix.basename(dir) };
    metas.set(parent, meta);
  }
  for (const [folder, meta] of metas) pulled.push({ path: folder ? `${folder}/meta.json` : "meta.json", text: JSON.stringify(meta, null, 2) + "\n" });
  for (const [source, target] of attachments) {
    pulled.push({ path: target, base64: fs.readFileSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ root, source)).toString("base64") });
  }
  ctx.log(`obsidian: ${notes.length} notes, ${attachments.size} images`);
  return pulled;
}
