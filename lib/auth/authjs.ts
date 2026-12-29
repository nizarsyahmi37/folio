import type { AuthProvider, Viewer } from "./types";

/** The parts of an Auth.js session Folio reads. */
type Session = {
  user?: { id?: string | null; name?: string | null; email?: string | null; roles?: unknown; role?: unknown } | null;
} | null;

export type AuthjsOptions = {
  /** The reader's roles; by default `session.user.roles` or `session.user.role`. */
  roles?: (session: NonNullable<Session>) => string[];
  /** Auth.js's sign-in page. Default `/api/auth/signin`. */
  signIn?: string;
  /** Default `/api/auth/signout`. */
  signOut?: string;
};

function defaultRoles(session: NonNullable<Session>): string[] {
  const value = session.user?.roles ?? session.user?.role;
  const list = Array.isArray(value) ? value : [value];
  return list.filter((role): role is string => typeof role === "string" && role.length > 0);
}

/**
 * Auth.js (NextAuth) as Folio's auth provider. Pass the `auth` function
 * from your Auth.js setup; Folio does not depend on the package itself.
 * Add roles to the session in Auth.js's `session` callback.
 */
export function authjsProvider(auth: () => Promise<Session>, options: AuthjsOptions = {}): AuthProvider {
  const signIn = options.signIn ?? "/api/auth/signin";
  return {
    name: "Auth.js",
    async getViewer(): Promise<Viewer> {
      const session = await auth();
      if (!session?.user) return null;
      return {
        id: session.user.id ?? undefined,
        name: session.user.name ?? undefined,
        email: session.user.email ?? undefined,
        roles: (options.roles ?? defaultRoles)(session),
      };
    },
    signInHref: (returnTo) => `${signIn}?callbackUrl=${encodeURIComponent(returnTo)}`,
    signOutHref: () => options.signOut ?? "/api/auth/signout",
  };
}
