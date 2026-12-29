import type { Viewer } from "@/lib/source/access";

export type { Viewer };

/**
 * Tells Folio who is reading. Folio never stores sessions itself: a
 * provider reads them from wherever sign-in happens (Auth.js, a proxy in
 * front of the site, your own code). See lib/auth/config.ts.
 */
export type AuthProvider = {
  /** Shown on the workspace page. */
  name: string;
  /** The reader of the current request, or `null` when signed out. */
  getViewer(): Promise<Viewer>;
  /** Where to send a signed-out reader; `returnTo` is the page they wanted. */
  signInHref(returnTo: string): string;
  signOutHref?(): string;
};
