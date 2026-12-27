/** Screens: fetched, kept in memory and on disk by the server's TTL, warmed, refreshed and invalidated. */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getBaseUrl } from "../../storage";
import type { ScreenResponse, ScreenRequest } from "../types";
import { num } from "../knobs";
import { keptAfterWrite, ttlMsFor } from "./cacheCore";
import { post, withRetry } from "./http";
import { buildCapabilities } from "./capabilities";

// ---------------------------------------------------------------------------
// Persisted cache
//
// Everything the app draws comes from the server, so without a disk cache a
// cold start is a blank screen until the network answers — every launch, on
// every connection. Two things persist:
//
//   - The last bootstrap. A cold start paints from it at once and the fresh
//     one replaces it when it lands; offline, it IS the app.
//   - Every screen the server marked cacheable (cacheTtlSeconds > 0). They
//     load into the in-memory cache as STALE at boot, so a screen the user
//     has seen before appears instantly and refreshes behind itself.
//
// Both are keyed by the base url, and screens by the server's cacheVersion
// too, so pointing at another server or a server-side bump orphans every old
// entry rather than serving it. Screens that ask never to be cached
// (cacheTtlSeconds 0 — anything sensitive or live) are never written.
//
// Nothing here blocks: writes are fire-and-forget, and the one read at boot
// is small and bounded. A failure in any of it costs the cache, never the app.
// ---------------------------------------------------------------------------
const SCREEN_PREFIX = (base: string, ver: string) => `tulmi.cache.screen:${base}:${ver}:`;
let persistBase = "";
let persistVersion = "";

/**
 * Load persisted screens for this server + cacheVersion into memory, as stale,
 * and drop persisted screens from any other version. Called once per boot,
 * before the first screen renders.
 */
export async function hydrateScreenCache(cacheVersion: string): Promise<void> {
  try {
    const base = await getBaseUrl();
    persistBase = base;
    persistVersion = String(cacheVersion ?? "");
    const keys = await AsyncStorage.getAllKeys();
    const mine = SCREEN_PREFIX(base, persistVersion);
    const stale: string[] = [];
    const live: string[] = [];
    for (const k of keys) {
      if (!k.startsWith("tulmi.cache.screen:")) continue;
      (k.startsWith(mine) ? live : stale).push(k);
    }
    if (stale.length) AsyncStorage.multiRemove(stale).catch(() => {});
    if (!live.length) return;
    const rows = await AsyncStorage.multiGet(live);
    for (const [k, raw] of rows) {
      if (!raw) continue;
      try {
        const screen = JSON.parse(raw) as ScreenResponse;
        const cacheK = k.slice(mine.length);
        // Only fill what the session has not already fetched fresh.
        if (!screenCache.has(cacheK)) {
          requested.set(screen, cacheK);
          // Stale on arrival (at 0), but with the lifetime the server gave it: after a write, settleAfterWrite tells a
          // screen kept for minutes from one checked on every visit by this, and a disk copy once all read as 1 ms.
          screenCache.set(cacheK, { at: 0, ttlMs: ttlMsOf(screen) || 1, screen });
        }
      } catch { /* one bad row must not cost the rest */ }
    }
  } catch { /* cache only */ }
}

function persistScreen(cacheK: string, screen: ScreenResponse): void {
  if (!persistBase) return;
  const key = SCREEN_PREFIX(persistBase, persistVersion) + cacheK;
  AsyncStorage.setItem(key, JSON.stringify(screen))
    .then(async () => {
      // Bounded, not ordered: getAllKeys makes no promise about order, so this
      // drops SOME entries once over the cap, not the oldest. That is fine —
      // the cap is a disk guard, and anything dropped is refetched and
      // re-persisted on the next launch. It is only wrong if the cap is low
      // enough to thrash, which is why it sits well above the screen count.
      const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(SCREEN_PREFIX(persistBase, persistVersion)));
      const max = num("cache.persistMaxScreens", 80);
      if (keys.length > max) {
        await AsyncStorage.multiRemove(keys.slice(0, keys.length - max));
      }
    })
    .catch(() => {});
}

function unpersistScreens(cacheK?: string): void {
  if (!persistBase) return;
  const prefix = SCREEN_PREFIX(persistBase, persistVersion);
  if (cacheK) { AsyncStorage.removeItem(prefix + cacheK).catch(() => {}); return; }
  AsyncStorage.getAllKeys()
    .then((keys) => AsyncStorage.multiRemove(keys.filter((k) => k.startsWith(prefix))))
    .catch(() => {});
}

/**
 * Screens already fetched, keyed by screen + params.
 *
 * Every navigation used to be a full network round trip — with retry — before
 * anything could render, which is why moving between tabs and in and out of a
 * card felt slow. The backend has been sending `cacheTtlSeconds` on every
 * screen all along and the client simply ignored it.
 *
 * Entries are kept even once stale: a stale screen is shown IMMEDIATELY while a
 * fresh one is fetched behind it, so navigation is instant and the content
 * catches up. That is the right trade for screens that are almost always
 * unchanged between visits — and screens that must never be stale say so
 * themselves with cacheTtlSeconds: 0.
 */
type CacheEntry = { at: number; ttlMs: number; screen: ScreenResponse };
export const screenCache = new Map<string, CacheEntry>();

export function cacheKey(screenId: string, params?: Record<string, any>): string {
  return params && Object.keys(params).length
    ? `${screenId}::${JSON.stringify(params)}`
    : screenId;
}

/**
 * WHICH REQUEST A SCREEN ANSWERS — its cacheKey, kept beside the object rather than read off it.
 *
 * The shell matched what it drew to the top of the stack by `screen.screenId`, which is wrong twice over:
 *   - The same screen with other params (planHome's days, notes' filters, a mail bot's businesses — all
 *     `replace: true` onto the same id) matched the OLD copy, so the previous day stayed up, tappable, under the
 *     new one's key until the fetch landed: tap Tuesday, see Monday, tap a Monday row, land somewhere else.
 *   - The server answers some requests with another id ("home" and the old ids are "bots.home", a Spaces page with
 *     Spaces off is "bots.talk"), and that never matched at all, so the skeleton stayed up over a loaded screen.
 */
const requested = new WeakMap<ScreenResponse, string>();

/** The cacheKey of the request this screen was fetched (or loaded from disk) for; undefined for any other object. */
export function screenRequestKey(screen: ScreenResponse | null | undefined): string | undefined {
  return screen ? requested.get(screen) : undefined;
}

/** A cached screen, fresh or stale, or null. `stale` says whether to revalidate. */
export function peekScreen(
  screenId: string,
  params?: Record<string, any>,
): { screen: ScreenResponse; stale: boolean } | null {
  const hit = screenCache.get(cacheKey(screenId, params));
  if (!hit) return null;
  // ttlMs 0 means the screen asked never to be reused — drop it rather than
  // serving it stale, or a settings toggle would show its old value.
  if (hit.ttlMs <= 0) return null;
  return { screen: hit.screen, stale: Date.now() - hit.at > hit.ttlMs };
}

/**
 * Drop cached screens. Called after any write that could change what a screen
 * renders, so a saved setting is never followed by its own stale copy.
 */
/**
 * Warm the cache for screens the user is about to reach.
 *
 * A TTL only helps the SECOND visit; the first still waits on the network,
 * which is why every tab felt slow the first time even with caching on. The
 * tab destinations are known at boot, so they can be fetched while the user is
 * still reading the first screen — by the time they tap, it is already there.
 *
 * Sequential and silent on purpose: this is background work, so it must not
 * compete with the screen actually being looked at, and must never surface an
 * error for a screen nobody has asked for yet.
 */
export async function prefetchScreens(ids: string[]): Promise<void> {
  for (const id of ids) {
    // Skip only what is genuinely FRESH. Skipping anything merely cached made
    // this a no-op from the second launch onward: hydrateScreenCache loads
    // every persisted screen as stale, so `peekScreen` answered "already warm"
    // for all of them and nothing was ever refetched. The user saw yesterday's
    // numbers until they happened to open the tab.
    const hit = peekScreen(id);
    if (hit && !hit.stale) continue;
    try { await fetchScreen(id); } catch { /* silent: nobody is waiting on it */ }
  }
}

/** Everything in the cache, as the arguments that fetched it. */
function cachedTargets(): Array<{ screenId: string; params?: Record<string, any> }> {
  const out: Array<{ screenId: string; params?: Record<string, any> }> = [];
  for (const k of Array.from(screenCache.keys())) {
    const i = k.indexOf("::");
    if (i < 0) {
      out.push({ screenId: k });
      continue;
    }
    try {
      out.push({ screenId: k.slice(0, i), params: JSON.parse(k.slice(i + 2)) });
    } catch {
      out.push({ screenId: k.slice(0, i) });
    }
  }
  return out;
}

/**
 * Re-fetch every screen the cache holds, and write the results back to disk.
 *
 * The warm list covers the screens the server knows about; this covers the
 * rest — anything reached with params, anything opened last session. Run on
 * each launch and each foreground, so data that changed on the server (usage,
 * history, entitlement) is already correct the moment a screen is opened
 * rather than after the user watches it refresh.
 *
 * Sequential and silent: background work must never compete with the screen
 * being looked at, and must never raise an error for a screen nobody asked for.
 */
export async function refreshCachedScreens(o: { skipFresh?: boolean } = {}): Promise<void> {
  for (const t of cachedTargets()) {
    // The launch pass runs this straight after prefetchScreens, which has just fetched every warm screen: without
    // this every one of them went over the network twice, in the first seconds, queued in front of the taps.
    if (o.skipFresh && peekScreen(t.screenId, t.params)?.stale === false) continue;
    try { await fetchScreen(t.screenId, t.params); } catch { /* silent */ }
  }
}

export function invalidateScreens(screenId?: string): void {
  unpersistScreens(screenId ? cacheKey(screenId) : undefined);
  if (!screenId) { screenCache.clear(); return; }
  for (const k of Array.from(screenCache.keys())) {
    if (k === screenId || k.startsWith(`${screenId}::`)) screenCache.delete(k);
  }
}

/** How long a screen may be reused, in ms (cacheCore.ts ttlMsFor). */
const ttlMsOf = (screen: ScreenResponse): number => ttlMsFor(screen.cacheTtlSeconds, num("cache.screenTtlCapSeconds", 900));

/**
 * AFTER A WRITE: DROP WHAT IS KEPT FOR LONG, KEEP WHAT IS CHECKED ON EVERY VISIT ANYWAY.
 *
 * Any write used to drop every cached screen (invalidateScreens), so after one message sent every other tab opened on a
 * skeleton and a network round trip. That is right for a screen the server keeps for minutes (a settings page): its
 * kept copy is trusted without a fetch, so after a write it would show the old value. It is not needed for a screen the
 * server keeps for seconds (the Bots app's tabs, `cacheTtlSeconds: 1`): every visit to one already shows the kept copy
 * and checks it again behind it, so after a write it is simply marked stale and is checked on its next visit, like any
 * other. The line between the two is a knob (cache.keepAfterWriteMaxTtlSeconds, 60); 0 drops everything, as before.
 */
export function settleAfterWrite(): void {
  const keepMax = num("cache.keepAfterWriteMaxTtlSeconds", 60);
  for (const [k, e] of Array.from(screenCache.entries())) {
    if (keptAfterWrite(e.ttlMs, keepMax)) {
      screenCache.set(k, { ...e, at: 0 });
    } else {
      screenCache.delete(k);
      unpersistScreens(k);
    }
  }
}

/** Goes up at each sign-out: what was asked for before it belongs to the last account and is not kept. */
let era = 0;
export const accountEra = (): number => era;
export const nextAccountEra = (): void => { era += 1; };

export async function fetchScreen(screenId: string, params?: Record<string, any>): Promise<ScreenResponse> {
  const asked = era;
  const body: ScreenRequest = {
    screenId,
    params,
    capabilities: buildCapabilities(),
    // JS getTimezoneOffset is minutes BEHIND UTC (positive west) — negate so
    // the server receives the conventional "UTC+X in minutes" sign.
    tzOffsetMinutes: -new Date().getTimezoneOffset(),
  };
  const screen = await withRetry(() => post<ScreenResponse>("/v1/app/screen", body));
  requested.set(screen, cacheKey(screenId, params));
  if (asked !== era) return screen;
  const ttl = Number(screen.cacheTtlSeconds ?? 0);
  if (Number.isFinite(ttl) && ttl > 0) {
    persistScreen(cacheKey(screenId, params), screen);
    screenCache.set(cacheKey(screenId, params), {
      at: Date.now(),
      ttlMs: ttlMsOf(screen),
      screen,
    });
  } else {
    screenCache.delete(cacheKey(screenId, params));
  }
  return screen;
}
