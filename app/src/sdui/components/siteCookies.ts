/**
 * The phone's cookie store, for SiteView's account session (siteViewCore.ts decides what a cookie is and who it belongs to;
 * this only talks to the native module). httpOnly cookies cannot be read from a page, so a native cookie manager is the only
 * way to carry a sign-in: @preeternal/react-native-cookie-manager, a TurboModule.
 *
 * ONE STORE. react-native-webview with `incognito={false}` uses the app's default WKWebsiteDataStore on iOS and the process-wide
 * android.webkit.CookieManager on Android; this module's iOS "webKit" store is that same default WKWebsiteDataStore, and
 * on Android it is the same CookieManager. iOS has a second store, Foundation's NSHTTPCookieStorage, and `sharedCookiesEnabled`
 * on the WebView mirrors it both ways (the store's changes are written to Foundation, Foundation's cookies are written to the
 * store at each load). So on iOS a cookie that is cleared or set is cleared or set in BOTH, or the other one writes the old
 * cookie straight back.
 *
 * The module is required lazily and only when the binary has it, so an OTA update that reaches an older binary finds none,
 * declares nothing and changes nothing (cookieLib() is null).
 *
 * No value is ever logged here: not a cookie's, not a storage row's.
 */
import { Platform } from "react-native";
import { siteCookieModule } from "../../device/natives";
import {
  MAX_COOKIES, bareDomain, cookieBelongs, cookieUrl, dedupeCookies, expiryHeaders, fromLibCookie, probeHosts, toLibCookie,
  type LibCookie, type SiteCookie,
} from "./siteViewCore";

type Store = { iosCookieStore: "webKit" | "foundation" };
interface CookieLib {
  set(url: string, cookie: LibCookie, options?: Store): Promise<boolean>;
  setFromResponse(url: string, header: string): Promise<boolean>;
  getAsArray(url: string, options?: Store): Promise<ReadonlyArray<LibCookie>>;
  getAllAsArray(options?: Store): Promise<ReadonlyArray<LibCookie>>;
  clearByName(url: string, name: string, options?: Store): Promise<boolean>;
  clearAllStores?(): Promise<boolean>;
}

let lib: CookieLib | null | undefined;

/** The cookie module, or null when this binary does not have it. Never throws. */
export function cookieLib(): CookieLib | null {
  if (lib !== undefined) return lib;
  lib = null;
  try {
    const c = siteCookieModule() as CookieLib | null;
    if (typeof c?.getAsArray === "function" && typeof c.set === "function" && typeof c.clearByName === "function") lib = c;
  } catch { lib = null; }
  return lib;
}

/** Signed out: the sites the account signed in to inside the app are signed out here too, so the next account does not open them as theirs. */
export async function forgetSiteCookies(): Promise<void> {
  try { await cookieLib()?.clearAllStores?.(); } catch { /* an older binary, or nothing kept */ }
}

/** Declared as the capability SiteViewSession: true only when the module is really here. */
export const siteSessionAvailable = (): boolean => cookieLib() !== null;

const ios = Platform.OS === "ios";
const WEB: Store = { iosCookieStore: "webKit" };
const FOUNDATION: Store = { iosCookieStore: "foundation" };
const nowSec = (): number => Math.floor(Date.now() / 1000);
const quiet = <T,>(p: Promise<T>): Promise<T | null> => p.catch(() => null);

/**
 * Every cookie one store holds for the site (httpOnly ones too). iOS: the whole store at once, which sees every subdomain and
 * path and keeps cookies that share a name. Android can only be asked by address, so it is asked at each of probeHosts.
 */
async function list(hosts: string[], pageUrl: string, seen: string[], stores: Store[]): Promise<SiteCookie[]> {
  const c = cookieLib();
  if (!c) return [];
  const t = nowSec();
  const out: SiteCookie[] = [];
  if (ios) {
    for (const s of stores) {
      const all = await quiet(c.getAllAsArray(s));
      for (const x of all ?? []) { const k = fromLibCookie(x, "", t); if (k && cookieBelongs(k.domain, hosts)) out.push(k); }
    }
  } else {
    for (const h of probeHosts(hosts, pageUrl, seen)) {
      const got = await quiet(c.getAsArray(`https://${h}/`));
      for (const x of got ?? []) { const k = fromLibCookie(x, h, t); if (k && cookieBelongs(k.domain, hosts)) out.push(k); }
    }
  }
  return dedupeCookies(out).slice(0, MAX_COOKIES);
}

/** The cookies the WebView's store holds for the site now: what goes to the account. */
export const readSiteCookies = (hosts: string[], pageUrl: string, seen: string[]): Promise<SiteCookie[]> =>
  list(hosts, pageUrl, seen, [WEB]);

/** Removes the site's cookies from the WebView's store (and iOS's Foundation one) and no other site's. */
export async function clearSiteCookies(hosts: string[], pageUrl: string, seen: string[]): Promise<void> {
  const c = cookieLib();
  if (!c) return;
  for (const k of await list(hosts, pageUrl, seen, ios ? [WEB, FOUNDATION] : [WEB])) {
    const url = cookieUrl(k);
    if (ios) { await quiet(c.clearByName(url, k.name, WEB)); await quiet(c.clearByName(url, k.name, FOUNDATION)); continue; }
    // Android clears by name only where its WebView provider can say what a cookie is; otherwise, overwrite it with an expired one.
    if (await quiet(c.clearByName(url, k.name))) continue;
    for (const line of expiryHeaders(k.domain, k.name)) await quiet(c.setFromResponse(url, line));
  }
}

/** Puts the server's cookies into the WebView's store (and iOS's Foundation one). A cookie that cannot be set is skipped. */
export async function setSiteCookies(cookies: SiteCookie[]): Promise<void> {
  const c = cookieLib();
  if (!c) return;
  const t = nowSec();
  for (const k of cookies) {
    const m = toLibCookie(k, t);
    if (!m) continue;
    await quiet(ios ? c.set(m.url, m.cookie, WEB) : c.set(m.url, m.cookie));
    if (ios) await quiet(c.set(m.url, m.cookie, FOUNDATION));
  }
}

/** Host of a page's address, for the "hosts the page has been on" list. */
export const hostOfPage = (u: string): string => { try { return bareDomain(new URL(u).hostname); } catch { return ""; } };
