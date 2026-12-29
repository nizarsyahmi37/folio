import { authProvider } from "./config";
import type { AuthProvider, Viewer } from "./types";

export type { AuthProvider, Viewer };

/** The configured provider, or `null` when sign-in is off. */
export function getAuthProvider(): AuthProvider | null {
  return authProvider;
}

/** The reader of the current request; always `null` when sign-in is off. Reads request data. */
export async function getViewer(): Promise<Viewer> {
  return authProvider ? authProvider.getViewer() : null;
}
