# Folio

[![CI](https://github.com/nizarsyahmi37/folio/actions/workflows/ci.yml/badge.svg)](https://github.com/nizarsyahmi37/folio/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Documentation starter: Next.js, MDX, Tailwind, and shadcn/ui. Write in `content/docs/`, ship a reading experience with sidebar, table of contents, search, highlighted code and light/dark themes.

## Create a new site

```bash
npm create folio@latest my-docs
cd my-docs
npm run dev
```

It asks for the site name and URL, a color theme, the languages, the search provider and an AdSense id; each has a default and a flag (`--theme ink`, `--languages en,fr`…). Requires Node.js 20.9 or later. See [`packages/create-folio`](packages/create-folio) for options.

## Quick start (this repo)

```bash
npm install
npm run dev
```

| Route | URL |
| --- | --- |
| Home | http://localhost:3000 |
| Docs | http://localhost:3000/docs |
| Workspace (placeholder) | http://localhost:3000/dashboard |

## Customize

1. **Branding** — [`lib/site-config.ts`](lib/site-config.ts) (name, tagline, description).
2. **Navigation** — `links`, `layout` (`"notebook"` or `"docs"`), `banner` and `graph` in the same file.
3. **Theme** — `theme` in the same file: `paper` (warm, the default), `ink` or `slate`. Each preset passes WCAG AAA contrast in light and dark mode, checked by `npm run verify:a11y`; add your own in [`app/themes.css`](app/themes.css).
4. **Logo** — [`components/folio-logo.tsx`](components/folio-logo.tsx).
5. **Environment** — copy [`.env.example`](.env.example) to `.env.local`: `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_GITHUB_REPO` (GitHub link and "Edit this page"), `FEEDBACK_WEBHOOK_URL` (page feedback).
6. **shadcn/ui** — add components with `npx shadcn add <name>`. shadcn's Tailwind CSS is copied into [`app/shadcn.css`](app/shadcn.css) rather than installed; update it with `npm run update:shadcn-css`.

## Write docs

Add MDX under [`content/docs/`](content/docs/). File paths become URLs:

| File | URL |
| --- | --- |
| `content/docs/index.mdx` | `/docs` |
| `content/docs/guide/setup.mdx` | `/docs/guide/setup` |

Or edit docs pages, blog posts and changelog entries in the browser, with the page beside the source: `npm run edit`, then open `/edit`.

**Frontmatter** (recommended):

```yaml
---
title: Page title
description: Short summary for SEO and previews
---
```

**Sidebar** — add `meta.json` in each folder:

```json
{
  "index": { "title": "Introduction", "order": 1 },
  "setup": { "title": "Setup", "order": 2 }
}
```

Or list the order explicitly, with separators and links:

```json
{
  "title": "Guides",
  "defaultOpen": true,
  "pages": ["setup", "---Advanced---", "...", "[GitHub](https://github.com/you/repo)"]
}
```

`"..."` adds every page not listed; without it, unlisted pages stay out of the sidebar (they still have URLs). Add `"root": true` to a top-level folder's `meta.json` to make it a section with its own tab. Invalid frontmatter or `meta.json` fails the build with the file and field named.

**Code blocks** — highlighted at build time in both themes, at 7:1 contrast. `title="file.ts"`, `lineNumbers`, `{1,3-5}` line highlights and `// [!code ++]` notation work in the fence; ```` ```npm ```` blocks become npm / pnpm / yarn / bun tabs, ```` ```ts ts2js ```` adds a JavaScript tab and ```` ```ts twoslash ```` shows types on hover.

**MDX components** — `Callout`, `Tabs`, `Steps`, `Cards`, `Accordions`, `Files`, `TypeTable`, `AutoTypeTable`, `GithubInfo`, `CodeGroup`, `InlineTOC`, `FolioImage`, `FolioVideo`, `<Ad />` (see [`components/docs/mdx/index.tsx`](components/docs/mdx/index.tsx)). GitHub alerts (`> [!NOTE]`) and `:::tip` blocks become callouts; ```` ```files ```` blocks become file trees; ```` ```mermaid ```` blocks become diagrams; `$…$` is math (KaTeX).

**Images and includes** — images get their size at build time and open full size on click; `./image.png` next to a page works. `<include>./shared.mdx</include>` or `<include>lib/x.ts#region</include>` pulls in other files.

**Link checking** — `npm run validate-links` (also run before every build) fails on links to missing pages or `#anchors`; add `-- --external` to check external links.

**Search** — ⌘K / Ctrl K or `/`. Runs in the browser from an index built at `/api/search`; no service needed. Or set `NEXT_PUBLIC_ALGOLIA_*` to search Algolia, and `ALGOLIA_ADMIN_KEY` to upload the pages after each build (`npm run sync:search`).

**Graph view** — `/docs/graph` draws the docs as pages and the links between them, laid out at build time, with the same links listed as text. Linked from the sidebar; `graph: false` turns it off.

**Component registry** — the site is a shadcn registry: `npx shadcn add https://your-docs/r/callout.json` installs Folio's callout (or tabs, steps, cards, code groups…) in another app. Items are listed in [`registry.json`](registry.json) and served from `/r/`.

**Translations** — list languages in [`lib/i18n.ts`](lib/i18n.ts) and add `page.fr.mdx` next to `page.mdx` (or a folder per language). Translated docs live at `/fr/docs`; untranslated pages show the default language with a note. The header gets a language menu, pages get `hreflang` links, and right-to-left languages are mirrored. Interface text is in [`lib/i18n/messages/`](lib/i18n/messages/).

**Blog and changelog** — MDX in [`content/blog/`](content/blog/) (`date`, `author`, `tags`) and [`content/changelog/`](content/changelog/) (`version`, `date`) become `/blog`, tag pages and a `/changelog` timeline, with RSS and Atom feeds at `/blog/rss.xml`, `/blog/atom.xml` and `/changelog/rss.xml`.

**SEO** — canonical URLs, Open Graph and Twitter cards, a generated social image per page (`/og/…png`), JSON-LD, `/sitemap.xml` and `/robots.txt`. Set `NEXT_PUBLIC_SITE_URL` so they point at your domain.

**API reference** — list OpenAPI 3, GraphQL or AsyncAPI files in [`lib/api/config.ts`](lib/api/config.ts) and `npm run generate:api` (also run before `dev` and `build`) writes a page per operation, type or channel: parameters, schemas, curl/JavaScript/Python samples, and a **Try it** panel that sends requests through an allow-listed proxy.

**Content sources** — read the docs from a URL or a Git repository (MDX), Notion, an Obsidian vault or Sanity instead of `content/docs`: set `source` in [`lib/content-config.ts`](lib/content-config.ts). `npm run sync:content` (also run before `dev` and `build`) copies them into `.folio-cache/content`; on a running server, `revalidate` or `POST /api/revalidate` refreshes them, and `/api/draft` turns on draft mode.

**Access control** — `access: signed-in` or `access: staff` in frontmatter or `meta.json` keeps pages for signed-in readers or roles. Off by default; set an auth provider (Auth.js or a sign-in proxy) in [`lib/auth/config.ts`](lib/auth/config.ts). Those pages are rendered per request and left out of the static site, search, `llms.txt` and the MCP server for everyone else.

**Fast rebuilds** — compiled MDX is kept in `.folio-cache/mdx`, so only changed pages compile again. `npm run bench:content` times 1,000 generated pages.

The docs site itself (`npm run dev`, then `/docs`) covers each of these in detail.

## Project layout

```
content/docs/     # Your MDX (edit here)
content/blog/     # Blog posts
content/changelog/ # One file per release
content/api/      # API descriptions (OpenAPI, GraphQL, AsyncAPI)
lib/docs.ts       # Loads the docs, per reader
lib/content-config.ts # Where the docs come from (content/docs, Notion, Sanity, …)
lib/source/adapters/  # One file per content source
lib/auth/         # Sign-in providers for pages with `access`
lib/site-config.ts # Name, URL, theme, layout, links
lib/themes.ts     # Color presets (CSS in app/themes.css)
lib/i18n.ts       # Languages
lib/api/          # API reference: config, generator, playground proxy
components/docs/  # Sidebar, TOC, pager, MDX
app/(site)/       # Routes: home, docs, blog, changelog, dashboard
app/[lang]/       # Translated docs (/fr/docs), when there are languages
app/r/            # The shadcn registry (registry.json)
```

**pnpm** — pnpm ignores npm's `overrides`, so sites made by `create-folio` include a `pnpm-workspace.yaml` with the same overrides in pnpm's form, and allow esbuild's install script. In a pnpm workspace those settings belong in the workspace root's `pnpm-workspace.yaml`. If TypeScript still reports a module as missing after you install it, delete `tsconfig.tsbuildinfo`: the incremental cache can keep an earlier failed lookup.

## Upgrade

Sites made with `create-folio` hold their own copy of Folio. To bring one up to the latest version, commit your work and run:

```bash
npx create-folio@latest upgrade
```

Files you haven't changed are updated, your changes are merged with Folio's (conflicts are marked), files Folio moved are moved with your changes, and `content/` is left alone. Add `--dry-run` to see the changes first.

## Deploy

```bash
npm run build
npm start
```

Works on Vercel and any Node host. Set `NEXT_PUBLIC_SITE_URL` to your public URL. For "Last updated" dates from git history, build from a full clone (`fetch-depth: 0` on GitHub Actions, `VERCEL_DEEP_CLONE=true` on Vercel).

**Static hosting** — `npm run build:static` writes the whole site as plain files to `out/`, for GitHub Pages, Cloudflare Pages or a bucket. Page feedback, Ask AI and the MCP server need a server, so they are left out there.

**PDF and EPUB** — `npm run export:pdf` (after `npm run build`; uses your installed Chrome, Chromium or Edge, Node.js 22+) prints every page to `docs.pdf`, and `npm run export:epub` writes an e-book. `/print` is the same content as one printable page.

## Google AdSense (optional)

Ads are **off** until you set env vars (see [`.env.example`](.env.example)).

```mdx
<Ad />
```

Disable automatic doc placements on a page with frontmatter `ads: false`.

## Accessibility

Folio aims at WCAG 2.2 AAA for everything it draws, checks the pages you write (ATAG 2.0) and leaves the reader's own settings in charge (UAAG 2.0). See [Accessibility](content/docs/site/accessibility.mdx).

```bash
npm run check:content     # alt text, heading order, link text, captions… (runs before every build)
npm run verify:a11y       # contrast of every theme, after changing colors
npm run test:e2e          # every page in a browser: axe, focus, target size, reflow, text spacing
```

## Contributing

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run verify:a11y
npm run build
npm run check:bundle      # JavaScript per page, against bundle-budget.json
npx playwright install chromium
npm run test:e2e          # browser tests: smoke paths and every page against WCAG 2.2 AAA
```

CI runs these checks and the `create-folio` smoke test on every push and pull request.

## License

[MIT](LICENSE)
