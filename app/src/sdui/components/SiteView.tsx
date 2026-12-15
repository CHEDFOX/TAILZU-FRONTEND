/**
 * SiteView: a real site, signed in on this phone (the server's shared/types/sdui.ts SITE_VIEW; decisions in siteViewCore.ts).
 *
 * Two modes:
 *   signin  the site's own sign-in page, full size, in a WebView that KEEPS what the site sets — so the person signs in once,
 *           with their own keyboard and the SMS code filling itself in, and stays signed in here as any browser would. When
 *           the sign-in has given way to a signed-in page it fires onComplete { site, url }: a host name, never a session.
 *   read    unseen: opens a page of that site with the session already here, reads it by the server's own walk, and fires
 *           onResult with the words. The server makes the card. Without a `session` prop nothing of the session leaves the phone.
 *
 * Unlike LiveView this WebView is NOT incognito, and that is the point: a sign-in nobody keeps is a sign-in every time. It
 * is still held to the site — the page itself may go only to the site's hosts and the sign-in pages it hands off to — and
 * the current address is always shown, so what somebody is typing into is never a surprise.
 *
 * THE ACCOUNT'S SESSION (a `session` prop, and only where the build has the native cookie module): the sign-in belongs to the
 * account, not this phone. Before the site opens, the WebView waits (on Android on about:blank, on the iPhone on an empty page
 * given as text, because the iPhone's web view cannot be given about:blank as an address: it took the app down, 8.9.3 build 89)
 * while the account's cookies are loaded into its store; once the person is through (or a read has answered) what its store holds for the site goes back. siteSession.ts
 * does the two trips, siteViewCore.ts has the rules. Without a `session`, or without the module, none of this runs.
 *
 * The scripts are the server's (its src/sites/phone.ts), passed in the props, so how a page is read changes when the server
 * deploys. Every message back is untrusted: a page's own scripts can post here too, so it is parsed and capped, and the most
 * a lying page can do is fake a read of itself for the one person looking at it.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Platform, Text, View } from "react-native";
import { WebView } from "react-native-webview";
import type { CompProps } from "./props";
import {
  freshSignIn, holdSource, shownName, hostAllowed, mergeStorage, parseSiteMessage, pressed, rowsForOrigin, signInStep, siteHostsOf, siteViewOf,
  storageReadScript, storageWriteScript, wrapScript, type SignInState, type StorageRow,
} from "./siteViewCore";
import { siteSessionAvailable } from "./siteCookies";
import { openSession, saveSession } from "./siteSession";
import * as K from "../knobs";

/** How often a sign-in page is looked at: drawers animate in, and single-page sites change without a load. */
const LOOK_EVERY_MS = 2000;
/** How long a read waits after the page loads for a single-page site to draw its content. */
const READ_SETTLE_MS = 2500;
/** How long a read that said "not yet" waits before it is asked again. */
const READ_AGAIN_MS = 2000;
/** A read that has said nothing by now has failed. */
const READ_GIVE_UP_MS = 25_000;

/** How long the page's storage is waited for, and how long a sign-in waits for the account before it goes on (siteSession.ts). */
const STORE_WAIT_MS = 1500;
const SESSION_HOLD_MS = 5000;
/** The blank page is the first load; if it never says so, the account's session is fetched anyway. A hard stop on all of it. */
const BLANK_WAIT_MS = 1500;
const OPEN_CAP_MS = 10_000;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const hostOf = (u: string): string => { try { return new URL(u).hostname; } catch { return ""; } };

export function SiteView({ props, style, fire }: CompProps) {
  const p = useMemo(() => siteViewOf(props as Record<string, unknown>), [props]);
  const ref = useRef<WebView>(null);
  // With the account's session, the WebView holds (about:blank on Android, an empty page given as text on the iPhone, see
  // holdSource) until the session is in its store.
  const wants = useMemo(() => !!p?.session && siteSessionAvailable(), [p]);
  const [held, setHeld] = useState(wants);
  const [uri, setUri] = useState(wants ? "about:blank" : p?.url ?? "");
  const [here, setHere] = useState(p?.url ?? "");
  const [loading, setLoading] = useState(true);
  const sign = useRef<SignInState>(freshSignIn());
  const sent = useRef(false);
  const opening = useRef(false);
  const rows = useRef<StorageRow[]>([]);        // the account's localStorage, written once the site has loaded
  const wrote = useRef<"no" | "asked" | "done">("no");
  const signedOut = useRef(false);               // the account said signed out: a read of it has nothing to renew
  const pushed = useRef(false);
  const hereRef = useRef("");
  const seen = useRef<string[]>([]);             // hosts the page has been on, for a cookie store asked by address
  const storeWait = useRef<((v: { origin: string; rows: Array<[string, string]> }) => void) | null>(null);
  const ink = K.color("ui.SiteView.text", "#0A0A0A");
  const meta = K.color("ui.SiteView.meta", "#5C5C5C");

  const run = useCallback((kind: "shape" | "login" | "read") => {
    if (!p) return;
    const js = kind === "shape" ? p.scripts.shape : kind === "login" ? p.scripts.findLogin : p.scripts.read;
    ref.current?.injectJavaScript(wrapScript(kind, js));
  }, [p]);

  // THE ACCOUNT'S SESSION IN: fetched and put into the store, then the site opens. Any failure opens it as it was.
  const openSite = useCallback(() => {
    if (!p || !wants || opening.current) return;
    opening.current = true;
    void Promise.race([openSession(p).catch(() => null), sleep(OPEN_CAP_MS).then(() => null)]).then((o) => {
      if (o) { rows.current = o.storage; signedOut.current = o.signedOut; }
      setHeld(false);
      setUri(p.url);
    });
  }, [p, wants]);
  useEffect(() => {
    if (!held) return;
    const t = setTimeout(openSite, BLANK_WAIT_MS);
    return () => clearTimeout(t);
  }, [held, openSite]);

  // THE ACCOUNT'S SESSION OUT, once: the store's cookies for the site, and this origin's localStorage, to the account.
  const upload = useCallback(async () => {
    if (!p || !wants || pushed.current) return;
    pushed.current = true;
    const dump = await new Promise<{ origin: string; rows: Array<[string, string]> } | null>((resolve) => {
      if (!ref.current) return resolve(null);
      const t = setTimeout(() => { storeWait.current = null; resolve(null); }, STORE_WAIT_MS);
      storeWait.current = (v) => { clearTimeout(t); storeWait.current = null; resolve(v); };
      ref.current.injectJavaScript(storageReadScript());
    });
    await saveSession(p, hereRef.current || p.url, seen.current, mergeStorage(rows.current, dump, siteHostsOf(p)));
  }, [p, wants]);

  // SIGN-IN: look at the page every couple of seconds until they are through.
  useEffect(() => {
    if (!p || p.mode !== "signin" || held) return;
    const t = setInterval(() => { if (!sign.current.done) run("shape"); }, LOOK_EVERY_MS);
    return () => clearInterval(t);
  }, [p, run, held]);

  // READ: one read, or an error — never a page left open waiting.
  useEffect(() => {
    if (!p || p.mode !== "read" || held) return;
    const t = setTimeout(() => { if (!sent.current) { sent.current = true; fire("onError", "timeout"); } }, READ_GIVE_UP_MS);
    return () => clearTimeout(t);
  }, [p, fire, held]);

  // What a finished load does: the sign-in looks at the page, a read waits for it to settle.
  const afterLoad = useCallback(() => {
    setLoading(false);
    if (p?.mode === "read") setTimeout(() => { if (!sent.current) run("read"); }, READ_SETTLE_MS);
    else run("shape");
  }, [p, run]);

  const onMessage = useCallback((data: string) => {
    if (!p) return;
    const m = parseSiteMessage(data);
    if (!m) return;
    if (m.k === "error") {
      if (m.kind === "read" && !sent.current) { sent.current = true; fire("onError", m.message); }
      return;
    }
    // NOT YET: an orders page draws its orders a moment after it loads; the server's script says so, and is asked again.
    if (m.k === "wait") {
      if (p.mode === "read" && !sent.current) setTimeout(() => { if (!sent.current) run("read"); }, READ_AGAIN_MS);
      return;
    }
    if (m.k === "read") {
      if (p.mode !== "read" || sent.current) return;
      sent.current = true;
      fire("onResult", m.v);
      // The site may have renewed the session while it was read; the account keeps the renewed one (unless it had none to renew).
      if (!signedOut.current) void upload();
      return;
    }
    if (m.k === "store") { storeWait.current?.(m.v); return; }
    if (m.k === "stored") {
      // The account's localStorage is in: load the page again so it starts with it. Only the first answer to our own write counts.
      if (wrote.current !== "asked") return;
      wrote.current = "done";
      if (m.n > 0) ref.current?.reload(); else afterLoad();
      return;
    }
    if (p.mode !== "signin") return;
    if (m.k === "shape") {
      const r = signInStep(sign.current, m.v);
      sign.current = r.st;
      if (r.next === "findLogin") run("login");
      else if (r.next === "signedIn") {
        const done = () => fire("onComplete", { site: p.site, url: m.v.url });
        // The account is told first, and onComplete does not wait on it for more than a few seconds.
        if (wants) void Promise.race([upload(), sleep(SESSION_HOLD_MS)]).then(done, done); else done();
      }
      return;
    }
    if (m.k === "login") {
      const r = pressed(sign.current, m.v.clicked, here, p.home);
      sign.current = r.st;
      if (r.next === "goHome" && p.home) setUri(p.home);
    }
  }, [p, run, fire, here, upload, wants, afterLoad]);

  if (!p) return null;
  const read = p.mode === "read";

  const onLoaded = (url: string) => {
    if (held) { openSite(); return; }
    // The first page of an origin the account has storage for gets it, then loads again once.
    const mine = wrote.current === "no" ? rowsForOrigin(rows.current, url) : [];
    if (!mine.length) { afterLoad(); return; }
    wrote.current = "asked";
    ref.current?.injectJavaScript(storageWriteScript(new URL(url).origin, mine.map((r): [string, string] => [r[1], r[2]])));
    setTimeout(() => { if (wrote.current === "asked") { wrote.current = "done"; afterLoad(); } }, STORE_WAIT_MS + 500);
  };

  const view = (
    <WebView
      ref={ref}
      // about:blank never goes to the WebView as an address, whatever order the two states land in (holdSource says why).
      source={held || uri === "about:blank" ? holdSource(Platform.OS) : { uri }}
      style={{ flex: 1, backgroundColor: "#FFFFFF" }}
      // Kept, on purpose: this is where the person stays signed in. (LiveView is the opposite.)
      incognito={false}
      sharedCookiesEnabled
      thirdPartyCookiesEnabled
      domStorageEnabled
      cacheEnabled
      javaScriptEnabled
      javaScriptCanOpenWindowsAutomatically={false}
      setSupportMultipleWindows={false}
      allowFileAccess={false}
      allowFileAccessFromFileURLs={false}
      allowUniversalAccessFromFileURLs={false}
      allowsLinkPreview={false}
      allowsBackForwardNavigationGestures={!read}
      geolocationEnabled={false}
      mediaCapturePermissionGrantType="deny"
      onShouldStartLoadWithRequest={(req) => req.isTopFrame === false || hostAllowed(req.url, p.hosts)}
      onNavigationStateChange={(s) => {
        if (!s.url) return;
        setHere(s.url);
        hereRef.current = s.url;
        const h = hostOf(s.url);
        if (h && s.url !== "about:blank" && !seen.current.includes(h) && seen.current.length < 20) seen.current.push(h);
      }}
      onFileDownload={() => { /* nothing is saved from a site */ }}
      onMessage={(e) => onMessage(e.nativeEvent.data)}
      onLoadEnd={(e) => onLoaded(e.nativeEvent.url)}
      onError={() => { if (read && !sent.current) { sent.current = true; fire("onError", "load"); } }}
      onContentProcessDidTerminate={() => ref.current?.reload()}
    />
  );

  // A read is never seen: laid out at a phone's size, off the screen, so the page draws as it would for the person.
  if (read) {
    return (
      <View pointerEvents="none" style={{ position: "absolute", left: -10_000, top: 0, width: 390, height: 844, opacity: 0 }}>
        {view}
      </View>
    );
  }

  return (
    <View style={[{ flex: 1, overflow: "hidden" }, style]}>
      {/* Who the page really is, by name (shownName): the company, or Google or Apple while a sign-in is handed to them. */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 8 }} accessibilityRole="header">
        <Text style={{ color: meta, fontSize: 12 }}>{K.txt("siteView.secure", "Secure")}</Text>
        <Text style={{ color: ink, fontSize: 13, fontWeight: "600" }} numberOfLines={1}>{shownName(here, p)}</Text>
      </View>
      <View style={{ flex: 1 }}>
        {view}
        {loading && (
          <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF" }}>
            <ActivityIndicator color={ink} />
          </View>
        )}
      </View>
    </View>
  );
}
