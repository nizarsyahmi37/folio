# create-folio

Scaffold a [Folio](https://github.com/nizarsyahmi37/folio) documentation site: Next.js, MDX, Tailwind CSS, and shadcn/ui, with a sidebar, table of contents, light/dark themes, and AAA-contrast defaults.

```bash
npm create folio@latest my-docs
# or
pnpm create folio my-docs
yarn create folio my-docs
bun create folio my-docs
```

Then:

```bash
cd my-docs
npm install
npm run dev
```

Open http://localhost:3000/docs and write in `content/docs/`.

## Options

| Option | Description |
| --- | --- |
| `[directory]` | Where to create the site (prompted if omitted, default `my-docs`) |
| `--install` / `--no-install` | Install dependencies after scaffolding |
| `--git` | Initialise a git repository with an initial commit |
| `-y`, `--yes` | Accept defaults without prompting |

Requires Node.js 20.9 or later.

### pnpm

pnpm ignores npm's `overrides` and blocks install scripts it has not been told about, so the new site gets a `pnpm-workspace.yaml` that allows esbuild's script and repeats the overrides in pnpm's form. npm, Yarn and Bun skip the file.

Inside an existing pnpm workspace, pnpm only reads these settings from the workspace root, so create-folio prints them for you to add there instead of writing the file.

## Developing this package

The template is generated from the Folio app at the repo root (git-tracked files only) and is not committed.

```bash
cd packages/create-folio
npm run build:template      # refresh ./template
npm test                    # pack, scaffold from the tarball, check the result
npm test -- --build         # …and also install + next build the scaffolded site
npm publish                 # prepack rebuilds the template first
```

## Releasing

Releases publish from GitHub Actions with [npm trusted publishing](https://docs.npmjs.com/trusted-publishers) (no npm token) via [`release-create-folio.yml`](../../.github/workflows/release-create-folio.yml).

1. Bump the version: `npm version patch --no-git-tag-version` (or `minor` / `major`)
2. Add a `## <version> — <date>` entry to [`CHANGELOG.md`](CHANGELOG.md)
3. Commit and push: `chore(release): create-folio <version>`
4. Tag and push: `git tag -a create-folio@<version> -m "create-folio <version>" && git push origin create-folio@<version>`

The workflow checks the tag matches `package.json`, runs the smoke test, publishes to npm with provenance, and creates the GitHub release from the changelog entry.
