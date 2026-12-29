import type { ThemeName } from "./themes";

export type SiteLink = {
  text: string;
  url: string;
  /** Lucide icon name, e.g. `"BookOpen"`. */
  icon?: string;
  /** Opens in a new tab. Defaults to true for absolute URLs. */
  external?: boolean;
};

export type SiteRepo = {
  owner: string;
  name: string;
  branch: string;
  /** Folder of the docs inside the repo. */
  dir: string;
};

export type SiteBanner = {
  /** Change the id to show a dismissed banner again. */
  id: string;
  text: string;
  /** Optional link after the text. */
  link?: { text: string; url: string };
  dismissible?: boolean;
};

/**
 * The repository behind "Edit on GitHub" and the header GitHub link. Set
 * `NEXT_PUBLIC_GITHUB_REPO=owner/name` (and optionally `_BRANCH`), or let
 * Vercel's Git variables fill it in. Unset: neither link is shown.
 */
function repoFromEnv(): SiteRepo | undefined {
  const [owner, name] = (process.env.NEXT_PUBLIC_GITHUB_REPO ?? "").split("/");
  const branch =
    process.env.NEXT_PUBLIC_GITHUB_BRANCH ?? process.env.VERCEL_GIT_COMMIT_REF ?? "main";
  if (owner && name) return { owner, name, branch, dir: "content/docs" };
  if (process.env.VERCEL_GIT_PROVIDER === "github") {
    const o = process.env.VERCEL_GIT_REPO_OWNER;
    const n = process.env.VERCEL_GIT_REPO_SLUG;
    if (o && n) return { owner: o, name: n, branch, dir: "content/docs" };
  }
  return undefined;
}

const repo = repoFromEnv();

export const siteConfig: {
  name: string;
  tagline: string;
  description: string;
  url: string;
  /** Color preset: `paper`, `ink` or `slate` (lib/themes.ts). */
  theme: ThemeName;
  /** Docs layout: `notebook` (header across the top) or `docs` (full-height sidebar). */
  layout: "notebook" | "docs";
  /** Extra links in the header and the mobile menu. */
  links: SiteLink[];
  /** GitHub repository URL for the header icon. */
  github?: string;
  repo?: SiteRepo;
  banner?: SiteBanner;
  /** "Copy Markdown" and "Open in" buttons above each page. */
  pageActions: boolean;
  /** A graph of the docs and their links at /docs/graph, linked from the sidebar. */
  graph: boolean;
} = {
  name: "Folio",
  tagline: "A home for everything worth documenting.",
  description:
    "Folio is documentation for teams who care about clarity—beautiful writing, organized knowledge, and a calm reading experience.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  theme: "paper",
  layout: "notebook",
  links: [
    { text: "Blog", url: "/blog" },
    { text: "Changelog", url: "/changelog" },
    { text: "Workspace", url: "/dashboard" },
  ],
  github: repo ? `https://github.com/${repo.owner}/${repo.name}` : undefined,
  repo,
  pageActions: true,
  graph: true,
  // banner: { id: "v1", text: "Folio 1.0 is out.", link: { text: "Read more", url: "/docs" }, dismissible: true },
};

export { isExternalUrl } from "./url";
