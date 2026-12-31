/**
 * SiteView's decisions, with nothing of React Native in them (SiteView.tsx draws; this decides), so every rule here
 * runs under `node --test` on any machine.
 *
 * A SiteView is a REAL site in a real, persistent WebView: the person signs in to Swiggy or Amazon on the site's own
 * page, full size, with their own keyboard and the SMS code filling itself in, and stays signed in there the way any
 * browser does. Without a `session` prop (below) nothing of that session leaves the phone. What leaves is what a page said — read here, sent as
 * words — which the server turns into a card. (The server's docs/sites.md, "Signed in on the phone".)
 *
 * The scripts it runs come FROM the server (src/sites/phone.ts there), each an expression that evaluates to a plain
 * object; wrapScript is how one is run and its answer brought back. They live on the server so they change when it
 * deploys, without a build.
 *
 *   siteViewOf(props)     the node's props, checked: anything missing or malformed is no SiteView at all
 *   hostAllowed(url, h)   where the page itself may go: the site, and the sign-in pages a site hands off to
 *   wrapScript(k, js)     a server script made into something injectJavaScript can run and answer from
 *   parseSiteMessage(d)   what came back, size-capped and shaped — every message is untrusted
 *   signInStep / pressed  the walk to the sign-in page, and noticing when they are through it
 *   readOf(v)             a read, trimmed to what the server's route accepts
 *
 * THE ACCOUNT'S SESSION (a build that declares SiteViewSession; siteSession.ts does it, this decides): the server keeps each
 * site's cookies and localStorage for the account, encrypted, and every device loads them before the site opens and sends them
 * back after. Only what a page said used to leave the phone; with a `session` prop the session does too, to our own API and
 * nowhere else. Everything below that is about it is a pure rule so it runs under `node --test`:
 *
 *   sessionAtOf(v)        the path on our API, or nothing (starts /v1/, no scheme, no //, no ..)
 *   siteHostsOf(p)        the site's own hosts; the hand-offs (signInHosts.ts) are not the site's session and never leave
 *   probeHosts(...)       the host names to ask a store that can only be asked by address
 *   cookieBelongs / fromLibCookie / toLibCookie   a cookie between the cookie library's shape and the server's, both ways
 *   expiryHeaders(h, n)   the "delete this cookie" Set-Cookie lines, for an Android WebView that cannot clear one by name
 *   sessionOf(raw, hosts) the server's answer, checked: a cookie for any other site is dropped, never set
 *   storageRowsOf / rowsForOrigin / storageWriteScript / storageReadScript / mergeStorage   localStorage in and out
 *   mayPut(cookies)       never an empty cookie list: it would wipe the account's session
 *
 * X0 DOING A THING ON THE SITE (mode "act", a build that declares SiteViewAct): the page is looked at, what it says goes to our own
 * API, one step comes back and is run, and the page is looked at again, with the person watching. What to do is the server's to say;
 * here is only what may come and go:
 *
 *   actAtOf(v)            where on our API to ask, and the few words sent with every look
 *   actReplyOf(raw)       the server's answer, checked and held to sensible waits
 *   actRetryMs(e, n)      whether a failed ask is tried again, and when
 */

import { SIGN_IN_HANDOFFS } from "./signInHosts.ts";

export type SiteMode = "signin" | "read" | "act";

export interface SiteScripts { shape: string; findLogin: string; read: string }

export interface SiteViewProps {
  mode: SiteMode;
  /** Where to start: the site's own sign-in page (or, in read mode, the page to read). */
  url: string;
  /** The site's home, for when the start is not a sign-in and has nothing to press. */
  home?: string;
  /** The host shown to the person, so what they are typing into is never a surprise. */
  site: string;
  /** Host names the page itself may go to: the site's, and a social sign-in's. */
  hosts: string[];
  scripts: SiteScripts;
  /** The account's session for this site: a checked path on our API, the same for GET and PUT (see sessionAtOf). */
  session?: { at: string };
  /** Mode "act": where on our API each look at the page is sent, with these few fields beside it. */
  act?: { at: string; body: Record<string, string | number | boolean> };
}

const MAX_SCRIPT = 20_000;
/** Only https: a SiteView keeps the person's cookies, and a page over http could be anyone's. */
const isHttps = (u: string): boolean => /^https:\/\//i.test(u);

const hostOfUrl = (u: string): string => {
  try { return new URL(u).hostname.toLowerCase().replace(/\.$/, ""); } catch { return ""; }
};

/** A name a site owns as a whole ("swiggy.com", "flipkart.co.in"), not a public suffix ("com", "co.in"). */
function ownable(h: string): boolean {
  const labels = h.split(".");
  if (labels.length < 2 || labels.some((l) => !l)) return false;
  const generic = ["co", "com", "org", "net", "gov", "ac", "edu"];
  return !(labels.length === 2 && labels[1].length === 2 && generic.includes(labels[0]));
}

/**
 * Is `h` the same site as the page's own host: that host, one of its subdomains, or the name the site owns that the host
 * is under (www.swiggy.com is swiggy.com's)? A screen that names any other host is refused, so a SiteView can only ever
 * be the site it opens on.
 */
export function sameSite(h: string, pageHost: string): boolean {
  if (!h || !pageHost) return false;
  return h === pageHost || h.endsWith(`.${pageHost}`) || (pageHost.endsWith(`.${h}`) && ownable(h));
}

/** The node's props, or null: a SiteView that cannot say where it is or what it may do draws nothing. */
export function siteViewOf(p: Record<string, unknown> | null | undefined): SiteViewProps | null {
  if (!p) return null;
  const mode = p.mode === "read" || p.mode === "signin" || p.mode === "act" ? p.mode : null;
  const url = typeof p.url === "string" && isHttps(p.url) ? p.url : "";
  const site = typeof p.site === "string" ? p.site.trim().toLowerCase() : "";
  const hosts = Array.isArray(p.hosts) ? p.hosts.filter((h): h is string => typeof h === "string" && /^[a-z0-9.-]+$/i.test(h)).map((h) => h.toLowerCase()) : [];
  const s = (p.scripts ?? {}) as Record<string, unknown>;
  const ok = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= MAX_SCRIPT;
  if (!mode || !url || !site || !hosts.length || !ok(s.shape) || !ok(s.findLogin) || !ok(s.read)) return null;
  // The page it starts on, the name shown, and every host it may go to are one site; a sign-in may also hand off to
  // the sign-ins compiled in (signInHosts.ts), and nothing else. A screen that pairs a site with someone else's host draws nothing.
  const pageHost = hostOfUrl(url);
  if (!sameSite(site, pageHost)) return null;
  if (!hosts.every((h) => sameSite(h, pageHost) || (mode !== "read" && SIGN_IN_HANDOFFS.includes(h)))) return null;
  if (!hosts.some((h) => sameSite(h, pageHost)) || !hostAllowed(url, hosts)) return null;
  const home = typeof p.home === "string" && isHttps(p.home) && hostAllowed(p.home, hosts) && sameSite(hostOfUrl(p.home), pageHost) ? p.home : undefined;
  const at = sessionAtOf((p as { session?: unknown }).session);
  // Doing a thing with nowhere to ask what to do draws nothing.
  const act = mode === "act" ? actAtOf(p.act) : undefined;
  if (mode === "act" && !act) return null;
  return { mode, url, site, hosts, ...(act ? { act } : {}), scripts: { shape: s.shape, findLogin: s.findLogin, read: s.read }, ...(home ? { home } : {}), ...(at ? { session: { at } } : {}) };
}

/**
 * Where the page itself may go. A site's sign-in hands off to other places (Google, Apple, the site's own auth
 * host), and those are in `hosts`; anywhere else the page tries to take itself is refused, so a SiteView is the
 * site and never a browser that wandered off. about:blank is allowed — WebViews start there.
 */
export function hostAllowed(url: string, hosts: string[]): boolean {
  if (url === "about:blank") return true;
  let h = "";
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    h = u.hostname.toLowerCase().replace(/\.$/, "");
  } catch { return false; }
  return hosts.some((a) => h === a || h.endsWith(`.${a}`));
}

/**
 * A server script, made runnable by injectJavaScript and able to answer. The answer is posted as `{ k, v }`, or
 * `{ k, e }` if it threw — so a script that breaks on some site says so rather than going quiet. The trailing
 * `true` is what injectJavaScript on iOS wants as the last value.
 */
export function wrapScript(kind: "shape" | "login" | "read" | "look" | "did", script: string): string {
  return `(function(){var k=${JSON.stringify(kind)};try{var v=(${script});window.ReactNativeWebView.postMessage(JSON.stringify({k:k,v:v}));}catch(e){window.ReactNativeWebView.postMessage(JSON.stringify({k:k,e:String(e&&e.message||e).slice(0,200)}));}})();true;`;
}

/** `wall`: a check for people stands before the site, and is theirs to pass. `inside`: the page has a way out on it, so they are signed in already. */
export interface PageShape { url: string; title: string; signIn: boolean; loginLink: boolean; wall?: boolean; inside?: boolean }
export interface PageRead { url: string; title: string; text: string; elements: Array<{ id: string; role: string; label?: string }> }

export type SiteMessage =
  | { k: "shape"; v: PageShape }
  | { k: "login"; v: { clicked: string | null } }
  | { k: "read"; v: PageRead }
  /** A read script that says the page has not drawn what it reads yet: ask again shortly (SiteViewWait). */
  | { k: "wait" }
  /** This origin's localStorage, as storageReadScript saw it (asked for by the phone, so only taken when it asked). */
  | { k: "store"; v: { origin: string; rows: Array<[string, string]> } }
  /** How many rows storageWriteScript wrote. */
  | { k: "stored"; n: number }
  /** The page as the server's own look tells it, passed on whole: the server checks it (mode "act"). */
  | { k: "look"; v: Record<string, unknown> }
  /** A step was run. What it did is seen on the next look. */
  | { k: "did" }
  | { k: "error"; kind: string; message: string };

const MAX_MESSAGE = 120_000;
/** A page's localStorage dump is far bigger than a read: 200 rows of up to 8192 characters, itself held to STORE_TOTAL. */
const MAX_STORE_MESSAGE = 1_200_000;
/** A look carries the page's words and every numbered thing on it. */
const MAX_LOOK_MESSAGE = 400_000;
const str = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");

/** What came back from the page, or null. Untrusted: the page's own scripts can post here too, so it is checked. */
export function parseSiteMessage(data: unknown): SiteMessage | null {
  if (typeof data !== "string" || !data || data.length > MAX_STORE_MESSAGE) return null;
  // Only a storage dump may be long (our script writes the kind first), so a page cannot spend the room on anything else.
  if (data.length > MAX_MESSAGE && !data.startsWith('{"k":"store"') && !(data.length <= MAX_LOOK_MESSAGE && data.startsWith('{"k":"look"'))) return null;
  let m: Record<string, unknown>;
  try { m = JSON.parse(data) as Record<string, unknown>; } catch { return null; }
  if (!m || typeof m !== "object") return null;
  const k = m.k;
  if (typeof m.e === "string" && (k === "shape" || k === "login" || k === "read" || k === "look" || k === "did")) return { k: "error", kind: k, message: m.e.slice(0, 200) };
  const v = (m.v ?? {}) as Record<string, unknown>;
  if (k === "shape") return { k, v: { url: str(v.url, 2000), title: str(v.title, 200), signIn: v.signIn === true, loginLink: v.loginLink === true, ...(v.wall === true ? { wall: true } : {}), ...(v.inside === true ? { inside: true } : {}) } };
  if (k === "login") return { k, v: { clicked: typeof v.clicked === "string" ? v.clicked.slice(0, 80) : null } };
  if (k === "store") return { k, v: { origin: str(v.origin, 300), rows: storeRowsOf(v.rows) } };
  if (k === "stored") return { k, n: typeof v.n === "number" && v.n >= 0 && v.n <= STORE_MAX_ROWS ? Math.floor(v.n) : 0 };
  if (k === "look") return typeof v.url === "string" && typeof v.text === "string" ? { k, v } : null;
  if (k === "did") return { k };
  if (k === "read") return v.wait === true ? { k: "wait" } : { k, v: readOf(v) };
  return null;
}

/** A read, held to what the server's route accepts (its own caps are the same). */
export function readOf(v: Record<string, unknown>): PageRead {
  const els = Array.isArray(v.elements) ? v.elements.slice(0, 400) : [];
  return {
    url: str(v.url, 2000), title: str(v.title, 200), text: str(v.text, 20_000),
    elements: els.flatMap((e) => {
      const x = (e ?? {}) as Record<string, unknown>;
      const id = str(x.id, 12), role = str(x.role, 16), label = str(x.label, 120);
      return id && role ? [{ id, role, ...(label ? { label } : {}) }] : [];
    }),
  };
}

// ------------------------------------------------------------------ the walk to the sign-in, and noticing it is done

export interface SignInState {
  /** A sign-in has been on screen. NOTHING IS "SIGNED IN" UNTIL ONE HAS: a page part way through loading looks like nothing. */
  sawSignIn: boolean;
  /** Pages where the site's own "Sign in" has already been pressed (or looked for), so it is pressed once each. */
  pressedOn: string[];
  /** The site's home has been tried, after a start that was not a sign-in and had nothing to press. */
  wentHome: boolean;
  /** Looks since the sign-in went away. Two in a row, a couple of seconds apart, before it counts. */
  clearLooks: number;
  /** Looks at a start that is not the site's home and has shown nothing yet: it is given the time to draw itself. */
  startLooks: number;
  /** There is nothing (more) here to press. */
  spent: boolean;
  /** A check for people is on screen: theirs to pass, so it is shown. */
  wall: boolean;
  /** How many times a page was asked again because it loaded anew at the same address. */
  again: number;
  done: boolean;
}

export const freshSignIn = (): SignInState => ({ sawSignIn: false, pressedOn: [], wentHome: false, clearLooks: 0, startLooks: 0, spent: false, wall: false, again: 0, done: false });

/** How often a sign-in page is looked at: quickly while it is still being found and they wait, then calmly while they type. */
export const lookEvery = (st: SignInState): number => (st.sawSignIn ? 2000 : 700);
/** How many looks a start gets to draw its form (about four seconds) before the site's home is tried in its place. */
export const START_LOOKS = 6;
/**
 * THE PAGE IS COVERED UNTIL ITS SIGN-IN IS THERE, AND A SITE WITHOUT ONE IS NEVER SHOWN IN ITS PLACE. A front page that opens, shifts, opens a
 * menu and turns into another page is not something to be shown, and a finger on it part way stops the walk. When this long has gone by, or this
 * long since there was nothing more to press (a page may draw its button late), the cover says that no sign-in was found, and stays: they may ask
 * to look for it themselves. The page goes on being looked at under it, and one that turns up late is shown.
 */
export const COVER_MS = 14_000;
export const COVER_REST_MS = 5_000;

export type Cover = "finding" | "none" | null;
/** What stands over the page: `open` ms since the site was opened (or since a check on it was passed), `spent` ms since there was nothing more to press (if so). */
export function coverOf(st: SignInState, ms: { open: number; spent?: number }): Cover {
  if (st.sawSignIn || st.done || st.wall) return null;
  return ms.open >= COVER_MS || (st.spent && (ms.spent ?? 0) >= COVER_REST_MS) ? "none" : "finding";
}

/** How many quiet looks in a row before "they are through": one would catch the blink between a number and its code. */
export const CLEAR_LOOKS = 2;

export type SignInNext = "wait" | "findLogin" | "goHome" | "signedIn";

/** A page without its fragment, so the same page after a drawer opens is still the same page. */
const pageOf = (url: string): string => url.split("#")[0] ?? url;

/**
 * One look at the page during a sign-in, and what to do about it.
 *
 *   a sign-in is showing            wait — the person is typing; note that one has been seen
 *   a check for people              wait — it is theirs to pass, and after a sign-in it is a part of it
 *   it was, and now is not, twice   signedIn — and no "Sign in" link on the page either, which a signed-in page lacks
 *   none seen, and a way out, twice signedIn — they were in already, from another time or on another device
 *   none yet, at a start of its own wait — a sign-in's address often draws its form a moment after it loads, and leaving it
 *                                   for the site's home in that moment is leaving the very page they wanted
 *   none seen yet, page not pressed findLogin — press the site's own "Sign in" here
 *   otherwise                       wait — there is nothing more to press here
 */
export function signInStep(st: SignInState, s: PageShape, o: { home?: string; loading?: boolean } = {}): { st: SignInState; next: SignInNext } {
  if (st.done) return { st, next: "wait" };
  if (s.signIn) return { st: { ...st, sawSignIn: true, wall: false, clearLooks: 0 }, next: "wait" };
  if (s.wall) return { st: { ...st, wall: true, clearLooks: 0 }, next: "wait" };
  if (st.wall) st = { ...st, wall: false };
  if (st.sawSignIn) {
    if (s.loginLink) return { st: { ...st, clearLooks: 0 }, next: "wait" };
    const clearLooks = st.clearLooks + 1;
    if (clearLooks >= CLEAR_LOOKS) return { st: { ...st, clearLooks, done: true }, next: "signedIn" };
    return { st: { ...st, clearLooks }, next: "wait" };
  }
  if (s.inside) {
    const clearLooks = st.clearLooks + 1, done = clearLooks >= CLEAR_LOOKS;
    return { st: { ...st, clearLooks, done }, next: done ? "signedIn" : "wait" };
  }
  if (st.clearLooks) st = { ...st, clearLooks: 0 };
  const here = pageOf(s.url);
  const atStart = !!o.home && here !== pageOf(o.home) && !s.loginLink && !st.wentHome && !st.pressedOn.length;
  // Its time is counted from when it has loaded: on a slow line that is most of the wait.
  if (atStart && st.startLooks < START_LOOKS) return { st: o.loading ? st : { ...st, startLooks: st.startLooks + 1 }, next: "wait" };
  if (!st.pressedOn.includes(here)) return { st: { ...st, pressedOn: [...st.pressedOn, here] }, next: "findLogin" };
  return { st, next: "wait" };
}

/**
 * What the site's "Sign in" press came to. Something pressed: wait, the next look will see the sign-in. Nothing to
 * press: try the site's home once — a start address that has moved, or a 404, has no "Sign in" on it — and after
 * that there is nothing more to press.
 */
export function pressed(st: SignInState, clicked: string | null, url: string, home: string | undefined): { st: SignInState; next: SignInNext } {
  if (st.done) return { st, next: "wait" };
  if (clicked) return { st: { ...st, spent: false }, next: "wait" };
  if (!st.wentHome && home && pageOf(url) !== pageOf(home)) return { st: { ...st, wentHome: true }, next: "goHome" };
  return { st: { ...st, spent: true }, next: "wait" };
}

/**
 * A page has loaded, and it is one that was asked already: "Continue on web" loads the very same address, and the walk to the sign-in went with
 * the page before it. So this one is asked too, a few times at most, for a page that never stops loading.
 */
export const LOADS_AGAIN = 3;
export function loadedAgain(st: SignInState, url: string): SignInState {
  const here = pageOf(url);
  if (st.done || st.sawSignIn || st.again >= LOADS_AGAIN || !st.pressedOn.includes(here)) return st;
  return { ...st, again: st.again + 1, pressedOn: st.pressedOn.filter((p) => p !== here), spent: false };
}

/** The site answered its start with "not there" (404, 410) or an error of its own: no waiting for a form, on to the site's home. */
export const startGone = (st: SignInState, status: number): SignInState =>
  !st.sawSignIn && !st.wentHome && (status === 404 || status === 410 || status >= 500) ? { ...st, startLooks: START_LOOKS } : st;

// ------------------------------------------------------------------ the account's session: cookies and localStorage

/** A cookie as the server keeps it (shared/types/sdui.ts SiteCookie). `expires` is seconds since the epoch; none = a session cookie. */
export interface SiteCookie {
  name: string; value: string; domain: string; path: string;
  expires?: number; secure?: boolean; httpOnly?: boolean; sameSite?: "lax" | "strict" | "none";
}
/** One localStorage entry with the origin it belongs to. */
export type StorageRow = [origin: string, key: string, value: string];

/** A cookie as @preeternal/react-native-cookie-manager reads and writes it (`expires` an ISO string). */
export interface LibCookie {
  name: string; value: string; domain?: string; path?: string;
  expires?: string; secure?: boolean; httpOnly?: boolean; sameSite?: "lax" | "strict" | "none";
}

/** The wait for the server, in either direction: a slow account must never hold a sign-in or an open page for long. */
export const SESSION_WAIT_MS = 5000;
/** Held to what a browser itself would keep, so a lying page or server cannot make this phone carry more. */
export const MAX_COOKIES = 300;
const MAX_COOKIE_VALUE = 8192;
/** 31 December 9999: a date a cookie library can write. */
const MAX_EXPIRES = 253_402_300_799;
export const STORE_MAX_ROWS = 200;
const STORE_MAX_KEY = 256;
const STORE_MAX_VALUE = 8192;
/** The most characters of localStorage one dump may hold, however many rows. */
const STORE_TOTAL = 400_000;

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/;
const TOKEN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]{1,256}$/;
const HOSTNAME = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/;

/**
 * Where the account's session lives on our API: the path the server sent, or nothing. It must start /v1/ and be a path and
 * nothing else — no scheme, no "//", no "..", no backslash, "@" or space, and no encoded dot or slash — because the phone's
 * login goes with the request, so a path that could leave /v1/ (or our server) must never be called.
 */
export function sessionAtOf(v: unknown): string | undefined {
  const at = (v as { at?: unknown } | null | undefined)?.at;
  if (typeof at !== "string" || at.length > 300 || !at.startsWith("/v1/")) return undefined;
  if (/[\\@\s]|\/\/|\.\.|:\/|%2e|%2f|%5c/i.test(at) || CONTROL.test(at)) return undefined;
  return at;
}

/** The hosts that are the site itself: a sign-in's hand-offs (Google, Apple, a company's) are other sites' sessions and are never kept or sent. A site that is one of those (github.com) is still itself. */
export const siteHostsOf = (p: { hosts: string[]; site?: string }): string[] => p.hosts.filter((h) => !SIGN_IN_HANDOFFS.includes(h) || (!!p.site && (h === p.site || h.endsWith(`.${p.site}`) || p.site === `www.${h}`)));

/** The domain a cookie names, lowercased and without the leading dot a domain cookie carries; "" when it is not a host name. */
export function bareDomain(d: unknown): string {
  if (typeof d !== "string") return "";
  const h = d.trim().toLowerCase().replace(/^\./, "");
  return h.length <= 253 && HOSTNAME.test(h) && !h.includes("..") ? h : "";
}

/** Does a cookie for this domain belong to the site (its host, a subdomain of it, or the parent the site owns)? */
export function cookieBelongs(domain: unknown, hosts: string[]): boolean {
  const d = bareDomain(domain);
  return !!d && hosts.some((h) => sameSite(d, h));
}

/**
 * The host names to ask a store that answers only for an address (Android's, and iOS's per-address reads): each of the
 * site's hosts, the page's own host, any host the page has been on, and "www." of each (a cookie for www.site.com is not
 * seen from site.com). Shortest first, so a cookie both can see is named for the broader. Only hosts under `hosts`.
 */
export function probeHosts(hosts: string[], pageUrl: string, seen: string[] = []): string[] {
  const out = new Set<string>();
  for (const raw of [...hosts, hostOfUrl(pageUrl), ...seen]) {
    const h = bareDomain(raw);
    if (!h) continue;
    out.add(h);
    if (!h.startsWith("www.")) out.add(`www.${h}`);
  }
  return [...out].filter((h) => h.includes(".") && hosts.some((a) => h === a || h.endsWith(`.${a}`))).sort((a, b) => a.length - b.length || a.localeCompare(b));
}

/**
 * A cookie the cookie library read, as the server keeps it. `fallbackHost` is the address it was asked at: Android's store
 * can give back a cookie's name and value alone, with no domain, and the address it was asked at is the honest label.
 * null for anything malformed, empty-named or already expired.
 */
export function fromLibCookie(c: unknown, fallbackHost: string, nowSec: number): SiteCookie | null {
  if (!c || typeof c !== "object") return null;
  const r = c as Record<string, unknown>;
  const name = typeof r.name === "string" && TOKEN.test(r.name) ? r.name : "";
  const value = typeof r.value === "string" && r.value.length <= MAX_COOKIE_VALUE && !CONTROL.test(r.value) && !r.value.includes(";") ? r.value : null;
  if (!name || value === null) return null;
  const rawDomain = typeof r.domain === "string" && r.domain ? r.domain.trim().toLowerCase() : fallbackHost;
  if (!bareDomain(rawDomain)) return null;
  const path = typeof r.path === "string" && /^\/[^\s;]*$/.test(r.path) ? r.path : "/";
  const out: SiteCookie = { name, value, domain: rawDomain, path };
  if (typeof r.expires === "string" && r.expires) {
    const ms = Date.parse(r.expires);
    if (Number.isFinite(ms)) {
      const sec = Math.floor(ms / 1000);
      if (sec <= nowSec) return null;
      out.expires = sec;
    }
  }
  if (typeof r.secure === "boolean") out.secure = r.secure;
  if (typeof r.httpOnly === "boolean") out.httpOnly = r.httpOnly;
  if (r.sameSite === "lax" || r.sameSite === "strict" || r.sameSite === "none") out.sameSite = r.sameSite;
  return out;
}

/** The address a cookie is set at (and cleared at): https://<domain without the dot><path>. */
export function cookieUrl(c: { domain: string; path: string }): string {
  return `https://${bareDomain(c.domain)}${c.path}`;
}

/**
 * A server's cookie, as the cookie library wants it: { url, cookie }. null when it cannot be set — malformed, or already
 * expired (a cookie the account kept past its date is not brought back to life). The domain keeps its leading dot, because
 * that is what tells a domain cookie from a host-only one. `sameSite: "none"` without `secure` is dropped to unspecified,
 * which the library would refuse outright.
 */
export function toLibCookie(c: SiteCookie, nowSec: number): { url: string; cookie: LibCookie } | null {
  if (!c || typeof c !== "object") return null;
  const domain = typeof c.domain === "string" ? c.domain.trim().toLowerCase() : "";
  if (!bareDomain(domain) || typeof c.path !== "string" || !/^\/[^\s;]*$/.test(c.path)) return null;
  if (typeof c.name !== "string" || !TOKEN.test(c.name)) return null;
  if (typeof c.value !== "string" || c.value.length > MAX_COOKIE_VALUE || CONTROL.test(c.value) || c.value.includes(";")) return null;
  const cookie: LibCookie = { name: c.name, value: c.value, domain, path: c.path };
  if (c.expires !== undefined) {
    if (typeof c.expires !== "number" || !Number.isFinite(c.expires) || c.expires <= nowSec) return null;
    const d = new Date(Math.min(c.expires, MAX_EXPIRES) * 1000);
    if (Number.isNaN(d.getTime())) return null;
    cookie.expires = d.toISOString();
  }
  if (c.secure === true) cookie.secure = true;
  if (c.httpOnly === true) cookie.httpOnly = true;
  if ((c.sameSite === "lax" || c.sameSite === "strict") || (c.sameSite === "none" && c.secure === true)) cookie.sameSite = c.sameSite;
  return { url: cookieUrl({ domain, path: c.path }), cookie };
}

/** One cookie per name, domain and path, the first one seen kept. */
export function dedupeCookies(list: SiteCookie[]): SiteCookie[] {
  const seen = new Set<string>();
  return list.filter((c) => {
    const k = `${c.name}\n${bareDomain(c.domain)}\n${c.path}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * The Set-Cookie lines that delete a cookie called `name` that an address under `host` can see: one for a host-only cookie
 * and one for a domain cookie at each level of the host the site could own. For a store that cannot clear by name (an old
 * Android WebView provider); the path is "/", the one a site almost always uses.
 */
export function expiryHeaders(host: string, name: string): string[] {
  const h = bareDomain(host);
  if (!h || !TOKEN.test(name)) return [];
  const gone = `${name}=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; Path=/`;
  const labels = h.split(".");
  const out = [gone];
  for (let i = 0; i < labels.length - 1; i++) {
    const d = labels.slice(i).join(".");
    if (ownable(d)) out.push(`${gone}; Domain=${d}`);
  }
  return out;
}

/** The server's localStorage rows, checked: https origins of the site's own hosts, and the size a browser's would be. */
export function storageRowsOf(v: unknown, hosts: string[]): StorageRow[] {
  if (!Array.isArray(v)) return [];
  const out: StorageRow[] = [];
  for (const r of v.slice(0, STORE_MAX_ROWS * 10)) {
    if (!Array.isArray(r) || r.length !== 3) continue;
    const [o, k, val] = r as unknown[];
    if (typeof o !== "string" || typeof k !== "string" || typeof val !== "string") continue;
    if (!k || k.length > STORE_MAX_KEY || val.length > STORE_MAX_VALUE) continue;
    let origin = "";
    try { origin = new URL(o).origin; } catch { continue; }
    if (origin !== o || !hostAllowed(o, hosts)) continue;
    out.push([o, k, val]);
  }
  return out;
}

/** A dump from the page: at most 200 rows, short keys, values up to 8192 characters, and a total that fits a message. */
function storeRowsOf(v: unknown): Array<[string, string]> {
  if (!Array.isArray(v)) return [];
  const out: Array<[string, string]> = [];
  let total = 0;
  for (const r of v) {
    if (out.length >= STORE_MAX_ROWS) break;
    if (!Array.isArray(r) || typeof r[0] !== "string" || typeof r[1] !== "string") continue;
    if (!r[0] || r[0].length > STORE_MAX_KEY || r[1].length > STORE_MAX_VALUE) continue;
    total += r[0].length + r[1].length;
    if (total > STORE_TOTAL) break;
    out.push([r[0], r[1]]);
  }
  return out;
}

/** The server's answer to the GET, or null when it is not one (a cookie list that is all refused is a bad answer, not an empty account). */
export function sessionOf(raw: unknown, hosts: string[], nowSec: number): { cookies: SiteCookie[]; storage: StorageRow[] } | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.cookies)) return null;
  const cookies: SiteCookie[] = [];
  for (const c of r.cookies.slice(0, MAX_COOKIES * 2)) {
    const x = c as SiteCookie;
    if (cookieBelongs(x?.domain, hosts) && toLibCookie(x, nowSec)) cookies.push(x);
    if (cookies.length >= MAX_COOKIES) break;
  }
  if (r.cookies.length > 0 && cookies.length === 0) return null;
  return { cookies, storage: storageRowsOf(r.storage, hosts) };
}

/** The rows of a loaded page's own origin, and only that exact origin: another origin's storage is never written into it. */
export function rowsForOrigin(rows: StorageRow[], pageUrl: string): StorageRow[] {
  let origin = "";
  try { origin = new URL(pageUrl).origin; } catch { return []; }
  return rows.filter((r) => r[0] === origin);
}

/**
 * Writes the rows into localStorage and says how many went in. It checks the page's origin itself, because the page may
 * have moved between the load and the script: a row for any other origin is not written.
 */
export function storageWriteScript(origin: string, rows: Array<[string, string]>): string {
  return `(function(){var n=0;try{var o=${JSON.stringify(origin)},r=${JSON.stringify(rows)};if(location.origin===o){for(var i=0;i<r.length;i++){try{localStorage.setItem(r[i][0],r[i][1]);n++;}catch(e){}}}}catch(e){}window.ReactNativeWebView.postMessage(JSON.stringify({k:"stored",v:{n:n}}));})();true;`;
}

/** Reads this origin's localStorage: at most 200 rows, keys up to 256 characters, values up to 8192, 400 000 in all. */
export function storageReadScript(): string {
  return `(function(){var rows=[],t=0;try{var s=window.localStorage;for(var i=0;i<s.length&&rows.length<${STORE_MAX_ROWS};i++){var k=s.key(i),v=k===null?null:s.getItem(k);if(k&&v!==null&&k.length<=${STORE_MAX_KEY}&&v.length<=${STORE_MAX_VALUE}&&t+k.length+v.length<=${STORE_TOTAL}){t+=k.length+v.length;rows.push([k,v]);}}}catch(e){}window.ReactNativeWebView.postMessage(JSON.stringify({k:"store",v:{origin:location.origin,rows:rows}}));})();true;`;
}

/**
 * What to send as `storage`: the rows the account already had, with the page's origin replaced by what the page holds now.
 * `dump` null means the page could not be asked (it was gone, or did not answer): the account's rows go back as they were,
 * so a failed read never wipes what the account kept.
 */
export function mergeStorage(had: StorageRow[], dump: { origin: string; rows: Array<[string, string]> } | null, hosts: string[]): StorageRow[] {
  if (!dump) return had;
  const fresh = storageRowsOf(dump.rows.map(([k, v]) => [dump.origin, k, v]), hosts);
  return [...had.filter((r) => r[0] !== dump.origin), ...fresh];
}

/**
 * What the site view shows while it holds for the account's session. The iPhone's web view (react-native-webview) loads an
 * address that has a host as a request, and any address without one through WKWebView's loadFileURL:allowingReadAccessToURL:,
 * which raises an exception for an address that is not a file. "about:blank" has no host and is not a file, so handing it over
 * as an address took the app down (8.9.3, build 89). On the iPhone the hold is therefore an empty page given as text, which
 * goes through loadHTMLString and is safe. Android opens about:blank as an address without trouble.
 */
export function holdSource(os: string): { html: string } | { uri: string } {
  return os === "ios" ? { html: "" } : { uri: "about:blank" };
}

/** May this be sent? Never without a cookie: an empty list would replace the account's session with nothing. */
export const mayPut = (cookies: SiteCookie[]): boolean => cookies.length > 0;

// ------------------------------------------------------------------ doing a thing on the site (mode "act")

/** Where each look goes: a path on our own API, held as the session's is, and a few plain fields sent with it (never `page`, which is the look). */
export function actAtOf(v: unknown): { at: string; body: Record<string, string | number | boolean> } | undefined {
  const at = sessionAtOf(v);
  if (!at) return undefined;
  const raw = (v as { body?: unknown }).body;
  const body: Record<string, string | number | boolean> = {};
  for (const [k, x] of Object.entries(raw && typeof raw === "object" ? raw as Record<string, unknown> : {}).slice(0, 8)) {
    if (k === "page") continue;
    if (typeof x === "string" ? x.length <= 8000 : typeof x === "number" || typeof x === "boolean") body[k] = x as string | number | boolean;
  }
  return { at, body };
}

export interface ActReply {
  /** What the screen is told, as the server wrote it: handed to on.onResult. */
  view: unknown;
  /** The one step to run on the page now. */
  run?: string;
  /** How long until the page is looked at again. */
  wait: number;
  over: boolean;
  /** Over, and what was wanted is on the site: on.onComplete runs. */
  complete: boolean;
}

/** The server's answer to a look. One that is not an answer is a wait, never a step. */
export function actReplyOf(raw: unknown): ActReply {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const run = typeof r.run === "string" && r.run.length > 0 && r.run.length <= MAX_SCRIPT ? r.run : undefined;
  const wait = typeof r.wait === "number" && Number.isFinite(r.wait) ? Math.min(15_000, Math.max(200, r.wait)) : 2000;
  const over = r.over === true;
  return { view: r.view, wait, over, complete: over && r.complete === true, ...(run && !over ? { run } : {}) };
}

/** A look that says nothing by now went with the page it was asked of: the page has moved on, and is looked at again. */
export const LOOK_WAIT_MS = 4000;
/** How often in a row an ask may fail before the screen is told. */
export const ACT_TRIES = 6;

/**
 * An ask that failed for the `n`th time in a row: how long until it is tried again, or null to give up. A refusal (the task has run
 * out, not signed in) is final; a busy server, or no connection for a moment, is not.
 */
export function actRetryMs(e: unknown, n: number): number | null {
  const status = (e as { status?: unknown } | null)?.status;
  if (typeof status === "number" && status < 500 && status !== 429 && status !== 408) return null;
  if (n >= ACT_TRIES) return null;
  return Math.min(10_000, 1000 * 2 ** (n - 1));
}
