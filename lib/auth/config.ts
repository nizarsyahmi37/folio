import type { AuthProvider } from "./types";
// import { authjsProvider } from "./authjs";
// import { trustedHeaderProvider } from "./trusted-header";
// import { auth } from "@/auth"; // Auth.js: https://authjs.dev/getting-started/installation

/**
 * Sign-in is off by default: every page is public and the site stays
 * fully static. Set a provider to serve pages with `access` set (see
 * lib/source/access.ts) to the readers allowed to see them.
 *
 *   export const authProvider = authjsProvider(auth);
 *   export const authProvider = trustedHeaderProvider({ user: "x-forwarded-email", roles: "x-forwarded-groups" });
 */
export const authProvider: AuthProvider | null = null;
