# Changelog

All notable changes to `create-folio` are listed here. Versions follow [Semantic Versioning](https://semver.org).

## 0.15.2 — 2026-12-31

### Template

- Security: `npm audit` reports no advisories. `js-yaml` and `minimatch` are updated, and an override makes the math plugins use the site's own KaTeX 0.19 instead of the vulnerable 0.16, so pages and the KaTeX stylesheet now match
- Display math has a little more room above and below, so KaTeX 0.19's limits and fractions aren't cut off with WCAG's text spacing
- The search button tells screen readers its shortcut is Ctrl K (⌘K on Apple devices) only; `/` was listed but never opened search
- Yarn gets the same pinned packages as npm and pnpm: `resolutions` in `package.json` repeat the `overrides`, and the create-folio smoke test checks they match

## 0.15.1 — 2026-12-31

### Template

- Fixed: closing search with a click outside, or by picking a result, no longer leaves an invisible backdrop over the page that blocks every click. A smoke test covers it
- Five small packages the Markdown tools use (`bail`, `ccount`, `character-entities-legacy`, `character-reference-invalid`, `collapse-white-space`) are installed from copies in `vendor/` instead of npm, so security scanners stop flagging them as unmaintained. The code is unchanged; `vendor/README.md` says how to update them
- The graph layout test counts the layout's work instead of timing it, so a busy machine can't fail it

### create-folio

- The pnpm settings it writes give the full path to the `vendor/` copies, from the workspace root when the site is inside a pnpm workspace

## 0.15.0 — 2026-12-31

### Template

- The page editor edits blog posts and changelog entries as well as docs pages. `/edit` lists each kind, **New page** asks which one and starts posts and entries with today's date, and the preview draws them the way their pages do. Editor links now start with the folder: `/edit/docs/…`, `/edit/blog/…`, `/edit/changelog/…`
- Double-clicking a code block or a component in the preview finds it in the source
- The image dialog lists the images already in the page's folder, written the way the page links them
- Fixed: the print page's contents links are 44 pixels tall, like every other target
- The smoke tests allow more time on a busy machine

## 0.14.0 — 2026-12-30

### Template

- Page editor: `npm run edit`, then open `/edit`. The source sits beside the page as your site renders it, which updates as you type. A toolbar, component snippets and a form for the title, description, icon and draft help you write. The build's accessibility checks run as you type, images ask for alt text, and double-clicking the preview finds that text in the source. Saving writes exactly what you typed and stops if the file changed on disk. It listens on your computer only, and no build includes it
- Social images are drawn the first time they are asked for and cached, instead of all at build time. Only the home page's is drawn during the build; a static export still draws them all. The design moved to `lib/og/render.tsx`
- The sidebar sent to the browser holds only what it shows, about a third smaller
- New docs page: Writing → Page editor

## 0.13.0 — 2026-12-30

### Template

- Large sidebars load once: past 200 entries, pages carry only the top levels and the browser loads the rest from `/docs-nav/<lang>.json`, so pages no longer grow with the site (316 kB → 142 kB per page with 1,000 extra pages)
- `npm run check:content` checks what you write before every build: alt text, heading order, link text, table headers, video captions and frame titles fail the build; diagrams without a description, missing transcripts and color-only instructions are warnings. Accept one with `{/* a11y-ignore rule */}` or `a11yIgnore` in frontmatter
- `npm run test:e2e` audits every page against WCAG 2.2 AAA: axe in light, dark and forced colors, plus focus, 44-pixel targets, line length, reflow at 320 pixels and text spacing
- Controls are at least 44 pixels; small text has 1.5 line spacing; long code and file names wrap
- Focus rings and the current page stay visible in forced colors
- Diagrams are named and described from Mermaid's `accTitle` and `accDescr`, and scroll from the keyboard
- Accordion titles take their heading level from the outline
- Search opens with ⌘K / Ctrl K only; the single-key `/` shortcut is gone (WCAG 2.1.4)
- The PDF export is tagged, the EPUB lists its accessibility features, and social images have alt text
- Fixed: tabs pointing at missing panels, duplicate landmark names, and headings that skipped a level in the docs
- New docs page: Accessibility

## 0.12.0 — 2026-12-30

### Template

- Browser tests: `npm run test:e2e` runs Playwright smoke tests on the home and docs pages (light and dark), search, the mobile menu, the graph view and the 404 page, each with an axe accessibility scan; run `npx playwright install chromium` once first
- JavaScript budget: `npm run check:bundle` checks each built page's gzipped JavaScript against `bundle-budget.json`, and fails if Mermaid, KaTeX or the search engine load up front
- CI runs both after the build and keeps the Playwright traces when a test fails
- Links styled as buttons (header, home, 404, dashboard, footer) are now real links for screen readers
- Search results can be reached with the keyboard
- The mobile menu closes after you follow a link
- The Performance guide covers the budget and the browser tests

## 0.11.0 — 2026-12-29

### create-folio

- Asks for the site's name, URL, color theme, languages, search provider and AdSense id; each has a default and a flag (`--name`, `--url`, `--theme`, `--languages`, `--search`, `--adsense`, `--algolia-*`), and `--yes` takes the defaults
- Answers are written to `lib/site-config.ts`, `lib/i18n.ts` and `.env.local`

### Template

- Theme presets: `theme` in `lib/site-config.ts` picks `paper` (default), `ink` or `slate`; every preset passes AAA contrast in light and dark mode, checked by `npm run verify:a11y`
- Graph view at `/docs/graph`: every page and the links between them, laid out at build time and listed as text too; linked from the sidebar, `graph: false` turns it off
- Component registry: `npx shadcn add <site>/r/callout.json` installs Folio's components in another app; items are listed in `registry.json`
- Algolia search: set `NEXT_PUBLIC_ALGOLIA_APP_ID`, `_SEARCH_KEY` and `_INDEX`; with `ALGOLIA_ADMIN_KEY`, `npm run sync:search` uploads the public pages after each build
- New docs: Themes, Graph view and Use them in another app

## 0.10.0 — 2026-12-29

### Template

- Content sources: set `source` in `lib/content-config.ts` to pull pages from a remote MDX site or Git repository, Notion, an Obsidian vault or Sanity; `npm run sync:content` (also run before `dev` and `build`) writes them to `.folio-cache/content`, and `revalidate` keeps a running site fresh
- Draft mode: `/api/draft` shows `draft: true` pages to editors (needs `FOLIO_PREVIEW_SECRET`); drafts are now hidden in production unless it is on
- `POST /api/revalidate` refreshes pulled content on demand (needs `FOLIO_REVALIDATE_SECRET`)
- Access control: `access: signed-in` or a list of roles in frontmatter or `meta.json` hides pages from everyone else; the sidebar and search show each reader only what they can open, and gated pages stay out of `llms.txt`, the sitemap and public search
- Sign-in is pluggable (`lib/auth/config.ts`, Auth.js or a trusted header) and off by default; `/dashboard` shows the reader's account
- Compiled MDX is cached in `.folio-cache/mdx`, so unchanged pages rebuild about 39× faster; `FOLIO_MDX_CACHE=0` turns it off and `npm run bench:content` measures it
- Folders with no visible pages no longer show in the sidebar
- New docs: Content sources, Access control and Performance

## 0.9.3 — 2026-12-29

### Template

- Frontmatter is read by Folio's own YAML reader (`lib/frontmatter.ts`) instead of `gray-matter`, which runs `---js` frontmatter as JavaScript; frontmatter in any language other than YAML now fails the build with the file's name
- Pages and collection entries read the same as before, dates included

## 0.9.2 — 2026-12-29

### Template

- `@tailwindcss/typography` is gone, and with it the `postcss-selector-parser` it pinned to a vulnerable 6.0.10 (GHSA-67xj-gfww-g738, GHSA-rj75-hqrm-r3gf); article styles now live in `app/prose.css`, in theme tokens, and render the same
- Hovering a link in an article thickens that link's underline only, not every link on the page
- If you used Tailwind's `prose` classes in your own components, keep them by installing `@tailwindcss/typography` and adding `@plugin "@tailwindcss/typography";` to `app/globals.css`

## 0.9.1 — 2026-12-29

### Template

- The API playground proxy refuses hosts on private networks (`localhost`, `10.0.0.0/8`, cloud metadata addresses…) unless they are listed in `playground.allowedHosts`
- The proxy only takes JSON requests that say they come from the site's own pages, caps all traffic at 300 requests a minute, can't have its per-client limit reset by rotating addresses, and refuses oversized requests and unsafe headers before reading them
- Text from API descriptions is written into generated pages as plain text: `{…}`, `<…>` and `import`/`export` lines can no longer run code or break the build
- Generated pages no longer overwrite each other when an operation is named `index` or two tags share a slug, and overview links follow the renamed pages
- The generator never deletes files outside its folder, and `<APIPage>`-style components only read files inside the project

## 0.9.0 — 2026-12-28

### Template

- API reference: list OpenAPI 3, GraphQL or AsyncAPI files in `lib/api/config.ts`; `npm run generate:api` (also run before `dev` and `build`) writes a page per operation, query, mutation, type and channel
- Operation pages show the method, path and servers, parameter tables, expandable request and response schemas, and example requests in curl, JavaScript and Python
- A "Try it" panel sends requests through `/api/proxy`, which only reaches the API's own servers (plus `playground.allowedHosts`), only serves this site's pages and limits each client to 30 requests a minute; static exports leave it out
- `<APIPage>`, `<GraphQLPage>` and `<AsyncAPIPage>` work in any page; their sections join the table of contents, search and the Markdown versions
- API pages show a method badge in the sidebar (`method` frontmatter)
- A sample Notes API in `content/api/` and an "API reference" docs section

## 0.8.0 — 2026-12-28

### Template

- Translations: list languages in `lib/i18n.ts` and add `page.fr.mdx` next to `page.mdx` (or one folder per language); translated docs are served at `/fr/docs`
- Pages without a translation show the default language's page with a note, and their canonical URL points to the original
- A language menu in the header; `/docs` redirects to the reader's language (from a cookie, then the browser's languages)
- `hreflang` links in pages and `sitemap.xml`; one search index per language, with Chinese and Japanese support
- Interface text in English, French, German, Spanish, Japanese, Chinese and Arabic (`lib/i18n/messages/`)
- Right-to-left languages are mirrored; code blocks keep reading left to right
- Routes moved into `app/(site)/`; a single-language site works as before
- An "Internationalization" docs page

### CLI

- `upgrade` moves files Folio moved (such as the routes now in `app/(site)/`) together with your changes, and removes the folders they leave empty

## 0.7.0 — 2026-12-27

### CLI

- `npx create-folio@latest upgrade` brings an existing site up to this version: files you haven't changed are replaced, your changes are merged with Folio's (conflicts are marked), `package.json` is merged key by key, and `content/` is left alone
- `--dry-run` shows the changes first, `--from <version>` names the starting version, and the command refuses to run with uncommitted changes unless `--force` is given
- New sites record their Folio version in `package.json` (`folio.version`); older sites are matched against each release

### Template

- A site with no blog posts builds again (0.6.0 required at least one)
- An "Upgrading" docs page

## 0.6.0 — 2026-12-27

### Template

- Search and social: canonical URLs, Open Graph and Twitter cards, a generated social image per page (`/og/…png`), JSON-LD, `/sitemap.xml` and `/robots.txt`; drafts get `noindex`
- A blog in `content/blog/` with tag pages, and a changelog in `content/changelog/` with an anchor per entry; RSS and Atom feeds for both
- `npm run build:static` writes the whole site as plain files to `out/`; feedback, Ask AI and the MCP server are left out there
- `/print` shows every docs page on one page; `npm run export:pdf` turns it into a PDF with the installed Chrome, Chromium or Edge, and `npm run export:epub` writes an EPUB
- `@types/mdx` and `mdast-util-directive`, imported directly, are now declared, so pnpm can resolve them
- KaTeX, the social-image fonts and Next.js are found when a workspace installs them above the site

### CLI

- New sites get a `pnpm-workspace.yaml` that allows esbuild's install script and repeats the npm `overrides` in pnpm's form
- Inside an existing pnpm workspace, the CLI prints those settings for the workspace root instead of writing the file

## 0.5.4 — 2026-12-26

### Template

- `postcss-selector-parser` (used by `@tailwindcss/typography`) patched to 6.1.6 through `overrides`, fixing two denial-of-service bugs in selector parsing (GHSA-67xj-gfww-g738, GHSA-rj75-hqrm-r3gf)

## 0.5.3 — 2026-12-26

### Template

- `es-define-property`, `object-assign`, `safer-buffer` and `side-channel` replaced with Socket's maintained versions through `overrides`

## 0.5.2 — 2026-12-25

### Template

- The shadcn CLI is no longer a dependency: its Tailwind CSS is copied into `app/shadcn.css`, removing 155 installed packages (add components with `npx shadcn add`)
- `npm run update:shadcn-css` updates `app/shadcn.css` from shadcn's latest, or a given, version
- The Socket overrides from 0.5.1 are removed, as their packages came only from shadcn

## 0.5.1 — 2026-12-25

### Template

- `image-size` upgraded to 2.1, fixing two denial-of-service bugs in its image parsers (CVE-2025-71329, CVE-2025-71330)
- `is-interactive`, `is-unicode-supported` and `yocto-spinner` replaced with Socket's maintained versions through `overrides`

## 0.5.0 — 2026-12-25

### Template

- Every docs page is also served as Markdown: add `.md` to its URL, or send `Accept: text/markdown`
- `/llms.txt` lists every page, and `/llms-full.txt` holds them all in one file
- "Copy Markdown" and "Open in" (ChatGPT, Claude, Cursor, Scira AI) buttons above each page; turn them off with `pageActions` in the site config
- A read-only MCP server at `/api/mcp` with `list_pages`, `search_docs` and `get_page` tools
- Ask AI: a chat panel that answers from the docs with Claude and links its sources; on when `ANTHROPIC_API_KEY` is set
- An agent skill (`skills/folio/SKILL.md`) that teaches coding agents to write Folio docs
- New "AI and agents" docs section

## 0.4.0 — 2026-12-25

### Template

- Callouts have their own color and icon per type (info, tip, important, warning, danger), with the type read out to screen readers
- GitHub alerts (`> [!NOTE]`) and `:::note` blocks become callouts
- New MDX components: `<Tabs>`, `<Steps>`, `<Cards>`, `<GithubInfo>`, `<Accordions>`, `<Files>` and `<TypeTable>`
- `<AutoTypeTable>` builds a props table from a TypeScript type at build time
- ```` ```files ```` blocks become file trees, and `### headings` inside `<Steps>` become steps
- `<include>` pulls in another file, or one `#region` of it
- Images are sized at build time (no layout shift) and open full size on click
- ```` ```ts ts2js ```` blocks show TypeScript and JavaScript tabs
- ```` ```ts twoslash ```` blocks show type information on hover and focus
- Math with KaTeX (`$…$` and `$$…$$`), with its CSS loaded only on pages that use it
- ```` ```mermaid ```` blocks drawn as diagrams that follow the light/dark theme
- Docs links and `#anchors` are checked before every build (`npm run validate-links`)

## 0.3.0 — 2026-12-24

### Template

- Search with ⌘K / Ctrl K or `/`, run in the browser from an index built at `/api/search`
- Code blocks highlighted in light and dark themes at 7:1 contrast, with titles, line numbers, line and word highlights, diff notation and a copy button
- `<CodeGroup>` tabs, and ```` ```npm ```` blocks shown as npm / pnpm / yarn / bun tabs
- "On this page" bar on small screens, `<InlineTOC />`, and `toc: false` / `full: true` in frontmatter
- Header links, GitHub link, sections from `"root": true` folders, a full-height `"docs"` layout, and sidebar icons
- Sidebar remembers open folders and keeps the current page in view
- Dismissible site banner
- Last updated date from git, "Edit this page on GitHub", and optional page feedback via `FEEDBACK_WEBHOOK_URL`
- Breadcrumbs use folder titles

## 0.2.0 — 2026-12-24

### Template

- New content engine: pages load through a content source and loader (`lib/source`)
- Frontmatter and `meta.json` are validated, with clear errors that name the file and field
- `meta.json` `pages` array sets sidebar order, and supports `"..."` (rest of the pages), `"---Label---"` separators and `"[Text](url)"` links
- Folder `meta.json` can set `title`, `defaultOpen` and `icon`
- Heading ids match GitHub's, so table of contents links line up with heading anchors
- Each page now has its headings and section text extracted, ready for search
- Unit tests with Vitest (`npm test`), run in CI

## 0.1.0 — 2026-12-24

First release.

### Added

- `npm create folio` scaffolds a new Folio documentation site
- Options: `[directory]`, `--install` / `--no-install`, `--git`, `-y` / `--yes`, `-h` / `--help`, `-v` / `--version`
- Detects npm, pnpm, yarn or bun from how it was run
- Refuses to write into a non-empty directory
- Sets the new project's `package.json` name from the directory

### Template

- Next.js 16.5.3 with Cache Components, MDX, Tailwind CSS 4 and shadcn/ui
- Sidebar from `meta.json`, table of contents, previous/next links, light/dark themes
- WCAG AAA contrast checks (`npm run verify:a11y`)
- Optional Google AdSense placements, off until configured
- Real 404 for unknown doc pages
