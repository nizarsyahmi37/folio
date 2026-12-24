# Changelog

All notable changes to `create-folio` are listed here. Versions follow [Semantic Versioning](https://semver.org).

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
