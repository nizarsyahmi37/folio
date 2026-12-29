import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pullSource } from ".";
import type { PulledFile } from "./types";

let vault: string;
let files: Record<string, PulledFile>;

function write(file: string, content: string | Buffer) {
  const full = path.join(vault, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

beforeAll(async () => {
  vault = fs.mkdtempSync(path.join(os.tmpdir(), "folio-vault-"));
  write("Home.md", "# Welcome\n\nSee [[Getting Started]] and [[Getting Started#First Steps|the first steps]].\n\n%%private note%%\n\n==Important== text with {braces}.\n");
  write("Getting Started.md", "---\ntags: [intro, setup]\n---\n\n## First Steps\n\nDo this.\n\n![[Diagram 1.png]]\n\n> [!warning] Mind the gap\n> Body text.\n\n> [!faq]- Folded\n> Hidden answer.\n");
  write("Guides/Guides.md", "Folder note.\n\n![[Snippet]]\n");
  write("Guides/Advanced Topics.md", "Back to [[Home]]. A [link](../Getting%20Started.md).\n");
  write("Guides/Snippet.md", "Embedded *text*.\n");
  write("attachments/Diagram 1.png", Buffer.from([137, 80, 78, 71]));
  write(".obsidian/app.json", "{}");
  write("Templates/Daily.md", "{{date}}");
  const pulled = await pullSource({ type: "obsidian", vault, exclude: ["Templates"] }, { env: {} });
  files = Object.fromEntries(pulled.map((f) => [f.path, f]));
});

afterAll(() => fs.rmSync(vault, { recursive: true, force: true }));

describe("obsidian", () => {
  it("maps notes, folders and attachments to URL-friendly paths", () => {
    expect(Object.keys(files).sort()).toEqual([
      "attachments/diagram-1.png",
      "getting-started.mdx",
      "guides/advanced-topics.mdx",
      "guides/index.mdx",
      "guides/snippet.mdx",
      "index.mdx",
      "meta.json",
    ]);
    expect(JSON.parse(files["meta.json"].text!)).toEqual({ guides: { title: "Guides" } });
  });

  it("turns wikilinks, highlights and comments into Markdown", () => {
    const home = files["index.mdx"].text!;
    expect(home).toContain("title: Home");
    expect(home).toContain("See [Getting Started](/docs/getting-started) and [the first steps](/docs/getting-started#first-steps).");
    expect(home).not.toContain("private note");
    expect(home).toContain("<mark>Important</mark> text with \\{braces}.");
  });

  it("turns embeds and callouts into images, text and callouts", () => {
    const page = files["getting-started.mdx"].text!;
    expect(page).toContain("keywords:\n  - intro\n  - setup");
    expect(page).toContain("![Diagram 1.png](./attachments/diagram-1.png)");
    expect(page).toContain(':::warning{title="Mind the gap"}\nBody text.\n:::');
    expect(page).toContain('<Accordion title="Folded">');
    expect(files["guides/index.mdx"].text).toContain("Embedded _text_.");
    expect(files["guides/advanced-topics.mdx"].text).toContain("Back to [Home](/docs). A [link](/docs/getting-started).");
  });
});
