/**
 * THE SCREEN CACHE'S RULES, with nothing of React Native in them (screens.ts applies them; cacheCore.test.ts holds them).
 */

/**
 * How long a screen may be reused, in ms: the server's cacheTtlSeconds, capped at `capSeconds`, so a backend that sends a
 * very long TTL cannot pin a screen in memory past the session it was fetched in. 0 for a screen that asked never to be reused.
 */
export function ttlMsFor(cacheTtlSeconds: unknown, capSeconds: number): number {
  const ttl = Number(cacheTtlSeconds ?? 0);
  return Number.isFinite(ttl) && ttl > 0 ? Math.min(ttl, capSeconds) * 1000 : 0;
}

/**
 * After a write, is a kept screen KEPT (marked stale, checked again on its next visit) or DROPPED? Kept when the server
 * keeps it for no longer than `keepMaxSeconds`: such a screen is shown and checked again on every visit anyway, so keeping
 * it changes nothing but the skeleton it saves. Dropped when it is kept for longer, as every screen once was: its kept copy is
 * trusted without a fetch, so it would show what the write changed as it was before. 0 drops everything.
 */
export function keptAfterWrite(ttlMs: number, keepMaxSeconds: number): boolean {
  return ttlMs > 0 && ttlMs <= Math.max(0, keepMaxSeconds) * 1000;
}
