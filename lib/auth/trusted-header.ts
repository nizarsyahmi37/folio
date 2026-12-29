import { headers } from "next/headers";
import type { AuthProvider, Viewer } from "./types";

export type TrustedHeaderOptions = {
  /** Header naming the signed-in reader, e.g. `x-forwarded-email`. */
  user: string;
  /** Header listing their roles (groups), e.g. `x-forwarded-groups`. */
  roles?: string;
  /** How the roles are separated. Default `,`. */
  separator?: string;
  /** Where the proxy signs people in. Default `/`. */
  signIn?: string;
  signOut?: string;
};

/**
 * Reads the reader from headers set by a proxy that signs people in
 * before the request reaches Folio: oauth2-proxy, Cloudflare Access,
 * Tailscale, a company gateway.
 *
 * Only use this when every request goes through that proxy and it
 * removes these headers from what the browser sends; otherwise anyone can
 * send them and read every page.
 */
export function trustedHeaderProvider(options: TrustedHeaderOptions): AuthProvider {
  const separator = options.separator ?? ",";
  return {
    name: "Proxy headers",
    async getViewer(): Promise<Viewer> {
      const list = await headers();
      const user = list.get(options.user)?.trim();
      if (!user) return null;
      const roles = options.roles
        ? (list.get(options.roles) ?? "").split(separator).map((role) => role.trim()).filter(Boolean)
        : [];
      return { id: user, name: user, email: user.includes("@") ? user : undefined, roles };
    },
    signInHref: (returnTo) => `${options.signIn ?? "/"}${options.signIn?.includes("?") ? "&" : "?"}rd=${encodeURIComponent(returnTo)}`,
    signOutHref: options.signOut ? () => options.signOut! : undefined,
  };
}
