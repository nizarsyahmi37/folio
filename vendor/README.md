# Vendored packages

Exact copies of small packages that the Markdown and MDX tools depend on.
They are finished, so they have not had a release in years, and security
scanners such as Socket flag them as unmaintained. `overrides` in
`package.json` installs these copies instead of the npm ones, as do
`resolutions` for Yarn and `pnpm-workspace.yaml` for pnpm. Each keeps its MIT license.

| Package | Version | Used by |
|---|---|---|
| [bail](https://github.com/wooorm/bail) | 2.0.2 | unified |
| [ccount](https://github.com/wooorm/ccount) | 2.0.1 | remark-gfm, hast-util-to-html, mdast-util-mdx-jsx |
| [character-entities-legacy](https://github.com/wooorm/character-entities-legacy) | 3.0.0 | parse-entities, stringify-entities |
| [character-reference-invalid](https://github.com/wooorm/character-reference-invalid) | 2.0.1 | parse-entities |
| [collapse-white-space](https://github.com/wooorm/collapse-white-space) | 2.1.0 | @mdx-js/mdx |

When a dependency asks for a newer major version of one of these, copy
`index.js`, `index.d.ts` and `license` from the new release and update the
version here and in its `package.json`.
