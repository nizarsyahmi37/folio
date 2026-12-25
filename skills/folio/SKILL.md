---
name: folio
description: Set up and write documentation with Folio, the Next.js docs starter (create-folio). Use when scaffolding a Folio site, adding or editing pages in content/docs, ordering the sidebar with meta.json, using Folio's MDX components (Callout, Tabs, Steps, Cards, Files, TypeTable, includes, math, Mermaid), or checking a Folio site before deploying.
---

# Folio

Folio turns MDX files in `content/docs/` into a docs site. URLs follow the folders:
`content/docs/guides/setup.mdx` is `/docs/guides/setup`, and `index.mdx` is the folder's own page.

## Start a site

```bash
npm create folio@latest my-docs
cd my-docs
npm install
npm run dev   # http://localhost:3000/docs
```

Site name, links, layout and banner live in `lib/site-config.ts`. Optional settings are in `.env.example`.

## Write a page

```mdx
---
title: Setup
description: Install and configure the tool.
---

# Setup

Text in Markdown. Use ## and ### for sections, without skipping levels.
```

Frontmatter: `title`, `description`, `icon` (Lucide name), `toc: false`, `full: true`, `draft: true` (left out of search and llms.txt), `ads: false`, `lang`, `keywords`, `image`. Unknown or wrongly typed fields fail the build with the file and field.

## Order the sidebar

`meta.json` next to the pages:

```json
{
  "title": "Guides",
  "pages": ["index", "setup", "---Reference---", "...", "[GitHub](https://github.com)"]
}
```

Or per page: `{ "setup": { "title": "Setup", "order": 1, "hidden": false } }`. `"root": true` makes a top-level folder a section tab; `"defaultOpen": true` opens it in the sidebar.

## Components

MDX here cannot run JavaScript, but plain data in props (strings, numbers, arrays, objects) works.

- Callouts: `<Callout type="info|tip|important|warning|danger" title="…">`, `> [!NOTE]`, or `:::tip[Title]` … `:::`
- `<Tabs items={["A", "B"]}><Tab value="A">…</Tab></Tabs>` (`groupId`, `persist`, `id` on a Tab to link to it)
- `<Steps>` with `###` headings inside, or `<Step>` elements
- `<Cards><Card title href description icon /></Cards>`, `<GithubInfo owner repo />`
- `<Accordions><Accordion title id>…</Accordion></Accordions>`
- File trees: a ```` ```files ```` block, or `<Files><Folder name defaultOpen><File name /></Folder></Files>`
- `<TypeTable type={{ prop: { type, default, description, required } }} />`, `<AutoTypeTable path="lib/x.ts" name="Props" />`
- `<include>../../snippets/x.mdx</include>`, `<include>lib/x.ts#region</include>`
- Code: ```` ```ts title="a.ts" lineNumbers {2} ````, ```` ```npm ```` (package manager tabs), ```` ```ts ts2js ````, ```` ```ts twoslash ````, `<CodeGroup>`
- Math with `$…$` and `$$…$$`; diagrams in ```` ```mermaid ````
- Images: `![alt](./image.png)` next to the page; `<FolioImage src alt caption />`

Leave a blank line after an opening tag and before its closing tag when the content inside is Markdown.

## Check before deploying

```bash
npm run validate-links   # internal links and #anchors (also runs before every build)
npm run lint && npm run typecheck && npm test
npm run verify:a11y      # contrast and UI source checks
npm run build
```

## For agents reading a Folio site

- `/llms.txt`: index of pages; `/llms-full.txt`: every page as Markdown.
- Any page as Markdown: add `.md` (`/docs/setup.md`), or send `Accept: text/markdown`.
- MCP server (Streamable HTTP) at `/api/mcp` with `list_pages`, `search_docs` and `get_page`.
