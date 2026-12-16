/**
 * THE APPLE WATCH'S SIGN-IN: the rules, with nothing to run (watchLink.ts runs them).
 *
 * The watch app (TAILZU-I-WATCH) signs in with a key of its own: the server's "desktop key" (POST /v1/auth/desktop/key, made
 * here while the person is signed in, named "Apple Watch"). The key signs nothing in by itself; the watch trades it at
 * /v1/auth/desktop/resume for a one-time sign-in that Supabase's /auth/v1/verify turns into the watch's OWN session. So this
 * phone and the watch never share a refresh token, and neither can sign the other out by renewing.
 */

/** What the watch is handed: the shape PhoneLinkInfo in TAILZU-I-WATCH watch/Session.swift reads. */
export interface WatchLinkInfo {
  api: string;
  supabaseUrl: string;
  anonKey: string;
  key: string;
  lang?: string;
}

/** As the server makes them (TAILZU-BACKEND tulmi/src/auth/deviceTokens.ts DESKTOP_KEY_RE). */
export const WATCH_KEY_RE = /^xdk_[A-Za-z0-9_-]{43}$/;

/** What the bridge says about the watch (modules/tulmi-bridge WatchState). */
export interface WatchStateLike {
  paired: boolean;
  installed: boolean;
  keyGone: string;
}

/**
 * What to do now. null: nothing (no paired watch with X0 on it: no key is made for a phone without one). Otherwise send the
 * link, after making a key when there is none, or when the watch said the one it holds is gone (`replaces` removes it).
 */
export function watchStep(state: WatchStateLike | null, held: string | null): { make: boolean; replaces?: string } | null {
  if (!state || !state.paired || !state.installed) return null;
  const good = typeof held === "string" && WATCH_KEY_RE.test(held);
  if (!good) return { make: true };
  if (state.keyGone && state.keyGone === held) return { make: true, replaces: held };
  return { make: false };
}

/** The JSON for the watch, or null when any part is missing or not what it should be (nothing half-made is sent). */
export function watchLinkJson(i: Partial<WatchLinkInfo>): string | null {
  const https = (u: unknown): u is string => typeof u === "string" && /^https:\/\/[^\s/]+/.test(u);
  // A development build may point at a server on the local network over http; the watch can reach that too.
  const api = typeof i.api === "string" && /^https?:\/\/[^\s/]+/.test(i.api) ? i.api.replace(/\/+$/, "") : null;
  if (!api || !https(i.supabaseUrl) || typeof i.anonKey !== "string" || !i.anonKey || typeof i.key !== "string" || !WATCH_KEY_RE.test(i.key)) return null;
  const out: WatchLinkInfo = { api, supabaseUrl: i.supabaseUrl.replace(/\/+$/, ""), anonKey: i.anonKey, key: i.key };
  if (typeof i.lang === "string" && /^[a-z-]{2,16}$/i.test(i.lang)) out.lang = i.lang;
  return JSON.stringify(out);
}
