/**
 * Fixed-window limiter kept in memory. Each server instance counts on its
 * own, which is enough to stop one client flooding the webhook.
 */
export function createRateLimiter({ limit, windowMs }: { limit: number; windowMs: number }) {
  const hits = new Map<string, { count: number; start: number }>();

  return function allow(key: string, now = Date.now()): boolean {
    // Drop old windows now and then so the map cannot grow without bound.
    if (hits.size > 10_000) {
      for (const [k, v] of hits) if (now - v.start >= windowMs) hits.delete(k);
    }
    const entry = hits.get(key);
    if (!entry || now - entry.start >= windowMs) {
      hits.set(key, { count: 1, start: now });
      return true;
    }
    if (entry.count >= limit) return false;
    entry.count += 1;
    return true;
  };
}
