/**
 * Who may read a page. Set `access` in a page's frontmatter, or in a
 * folder's meta.json for every page inside it (a page's own value wins):
 *
 *   access: public              # anyone (the default)
 *   access: signed-in           # anyone who is signed in
 *   access: staff               # signed-in readers with the `staff` role
 *   access: [staff, partners]   # either role
 *
 * Pages that are not public are left out of the static site, the sidebar
 * and search for everyone else, llms.txt, the MCP server and Ask AI. They
 * need an auth provider (lib/auth/config.ts) to be read at all.
 */
export type Access = string | string[];

/** `undefined` is public; otherwise `"signed-in"` or the roles allowed. */
export type PageAccess = "signed-in" | string[] | undefined;

/** The person reading, from the auth provider. `null` is signed out. */
export type Viewer = {
  id?: string;
  name?: string;
  email?: string;
  roles: string[];
} | null;

export function normalizeAccess(access: Access | undefined): PageAccess {
  if (access === undefined) return undefined;
  const values = (Array.isArray(access) ? access : [access]).map((value) => value.trim()).filter(Boolean);
  if (values.length === 0 || values.includes("public")) return undefined;
  if (values.includes("signed-in")) return "signed-in";
  return [...new Set(values)];
}

export function canRead(access: PageAccess, viewer: Viewer): boolean {
  if (access === undefined) return true;
  if (!viewer) return false;
  if (access === "signed-in") return true;
  return access.some((role) => viewer.roles.includes(role));
}

/** A short key for a viewer's view of the docs, for caching it. */
export function audienceKey(viewer: Viewer): string {
  if (!viewer) return "public";
  return `signed-in:${[...new Set(viewer.roles)].sort().join(",")}`;
}
