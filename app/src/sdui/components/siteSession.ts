/**
 * SiteView's two trips to the account's session (siteViewCore.ts has the rules; siteCookies.ts the phone's cookie store):
 *
 *   openSession  before the site opens: GET the account's cookies and put them in the WebView's store, replacing the site's.
 *   saveSession  once through (or once a read has answered): PUT what the WebView holds for the site.
 *
 * Both go through callEndpoint, the app's own API client, so the login rides along and the path is held to /v1/. Neither ever
 * throws and neither waits long: a session that cannot be reached means the site opens as it always did. No cookie or
 * storage value is logged.
 */
import { callEndpoint } from "../client/endpoint";
import { HttpError } from "../client/errors";
import { clearSiteCookies, readSiteCookies, setSiteCookies } from "./siteCookies";
import { SESSION_WAIT_MS, mayPut, sessionOf, siteHostsOf, type SiteViewProps, type StorageRow } from "./siteViewCore";

/** What opening found: the storage rows to write once the site has loaded, and whether the account is signed out of the site. */
export interface Opened { storage: StorageRow[]; signedOut: boolean }

const TIMED_OUT = Symbol("timed out");

/** The promise's answer, or TIMED_OUT after `ms` (the call itself is let go, its late answer ignored). */
async function within<T>(p: Promise<T>, ms: number): Promise<T | typeof TIMED_OUT> {
  p.catch(() => undefined);
  let t: ReturnType<typeof setTimeout> | undefined;
  try { return await Promise.race([p, new Promise<typeof TIMED_OUT>((r) => { t = setTimeout(() => r(TIMED_OUT), ms); })]); }
  finally { if (t) clearTimeout(t); }
}

/** GET the account's session and make the WebView's store match it for this site. null: carry on with what the WebView has. */
export async function openSession(p: SiteViewProps): Promise<Opened | null> {
  const at = p.session?.at;
  if (!at) return null;
  const hosts = siteHostsOf(p);
  let got: unknown;
  try {
    got = await within(callEndpoint("GET", at), SESSION_WAIT_MS);
  } catch (e) {
    // 404: signed out everywhere, so whatever sign-in this phone kept for the site is gone too.
    if (e instanceof HttpError && e.status === 404) {
      await clearSiteCookies(hosts, p.url, []);
      return { storage: [], signedOut: true };
    }
    return null;
  }
  if (got === TIMED_OUT) return null;
  const s = sessionOf(got, hosts, Math.floor(Date.now() / 1000));
  if (!s) return null;
  await clearSiteCookies(hosts, p.url, []);
  await setSiteCookies(s.cookies);
  return { storage: s.storage, signedOut: false };
}

/** PUT the site's cookies as the WebView holds them now, with `storage`. Silent when it fails, and never an empty cookie list. */
export async function saveSession(p: SiteViewProps, pageUrl: string, seen: string[], storage: StorageRow[]): Promise<void> {
  const at = p.session?.at;
  if (!at) return;
  try {
    const cookies = await readSiteCookies(siteHostsOf(p), pageUrl, seen);
    if (!mayPut(cookies)) return;
    await within(callEndpoint("PUT", at, { cookies, storage }), SESSION_WAIT_MS);
  } catch { /* the person is not told, and the sign-in does not wait on it */ }
}
