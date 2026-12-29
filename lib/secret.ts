import { createHash, timingSafeEqual } from "node:crypto";

/** Compares a secret from a request with the expected one in constant time. */
export function matchesSecret(given: string | null | undefined, expected: string | undefined): boolean {
  if (!expected || !given) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/** A same-site path to send the reader to: `/docs/a`, never `//evil.com` or a URL. */
export function localPath(value: string | null | undefined, fallback = "/docs"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\0-\x1f]/.test(value)) return fallback;
  return value;
}
