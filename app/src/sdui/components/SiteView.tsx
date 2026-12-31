/**
 * SiteView: a real site, signed in on this phone (the server's shared/types/sdui.ts SITE_VIEW; decisions in siteViewCore.ts).
 *
 * Three modes:
 *   signin  the site's own sign-in page, full size, in a WebView that KEEPS what the site sets — so the person signs in once,
 *           with their own keyboard and the SMS code filling itself in, and stays signed in here as any browser would. The page is
 *           covered until its sign-in is there, so what they see first is where they type; where none is found the cover says so and
 *           stays, and the site is not shown in its place (SiteNowhere.tsx). When the sign-in has given way to a signed-in page it
 *           fires onComplete { site, url }: a host name, never a session.
 *   read    unseen: opens a page of that site with the session already here, reads it by the server's own walk, and fires
 *           onResult with the words. The server makes the card. Without a `session` prop nothing of the session leaves the phone.
 *   act     X0 doing a thing on the site while they watch: the page is looked at, our own API says the ONE next step, it is run, and
 *           the page is looked at again, until the server says it is over. Every change in how it is going fires onResult; an order
 *           the site confirmed fires onComplete; a refusal or no connection fires onError. They can touch the page the whole time.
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
import { ActivityIndicator, Keyboard, Platform, Text, View } from "react-native";
import { WebView } from "react-native-webview";
import type { CompProps } from "./props";
import {
  LOOK_WAIT_MS, actReplyOf, actRetryMs, coverOf, freshSignIn, holdSource, hostAllowed, loadedAgain, lookEvery, mergeStorage, parseSiteMessage, pressed, rowsForOrigin, signInStep, siteHostsOf, siteViewOf,
  startGone, storageReadScript, storageWriteScript, wrapScript, type Cover, type SignInState, type StorageRow,
} from "./siteViewCore";
import { SignInGoesOn } from "./SignInGoesOn";
import { SiteNowhere } from "./SiteNowhere";
import { goesOnTo } from "./signInHosts";
import { siteSessionAvailable } from "./siteCookies";
import { openSession, saveSession } from "./siteSession";
import { callEndpoint } from "../client/endpoint";
import * as K from "../knobs";

/** A page that never says it has finished loading is taken as loaded by now. */
const LOAD_MOST_MS = 8000;
/** What the iPhone's web view calls an error when a page is only left for another: "cancelled" and "frame load interrupted". */
const LEFT_FOR_ANOTHER = [-999, 102];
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
  const [round, setRound] = useState(0);
  const [uri, setUri] = useState(wants ? "about:blank" : p?.url ?? "");
  const [here, setHere] = useState(p?.url ?? "");
  const [loading, setLoading] = useState(true);
  const sign = useRef<SignInState>(freshSignIn());
  // Over the page until its sign-in is there, and saying so where there is none (siteViewCore.ts coverOf): when the site was opened, and when
  // there was nothing more to press. `shut`: the site itself would not open. `lifted`: they asked to look for it themselves.
  const [cover, setCover] = useState<Cover>(p?.mode === "signin" ? "finding" : null);
  const [shut, setShut] = useState(false);
  const [lifted, setLifted] = useState(false);
  const since = useRef<{ open: number; from: number; spent?: number }>({ open: 0, from: 0 });
  const arriving = useRef(true);                 // the first page has not finished loading
  const sent = useRef(false);
  const opening = useRef(false);
  const rows = useRef<StorageRow[]>([]);        // the account's localStorage, written once the site has loaded
  const wrote = useRef<"no" | "asked" | "done">("no");
  const signedOut = useRef(false);               // the account said signed out: a read of it has nothing to renew
  const pushed = useRef(false);
  const hereRef = useRef("");
  // A sign-in that wants to go on at an address on no list: asked about, and let on for as long as this view stands (signInHosts.ts).
  const [asks, setAsks] = useState<{ host: string; url: string; form: boolean } | null>(null);
  const letOn = useRef<string[]>([]);
  const seen = useRef<string[]>([]);             // hosts the page has been on, for a cookie store asked by address
  const storeWait = useRef<((v: { origin: string; rows: Array<[string, string]> }) => void) | null>(null);
  const ink = K.color("ui.SiteView.text", "#0A0A0A");
  const meta = K.color("ui.SiteView.meta", "#5C5C5C");

  const run = useCallback((kind: "shape" | "login" | "read" | "look") => {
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

  // SIGN-IN: look at the page, quickly until its sign-in is there and then every couple of seconds, until they are through.
  useEffect(() => {
    if (!p || p.mode !== "signin" || held) return;
    since.current = { open: Date.now(), from: Date.now() };
    let t: ReturnType<typeof setTimeout>;
    const next = () => {
      const st = sign.current, now = Date.now(), at = since.current;
      // The time it is given starts again once they are past a check, and it is not spent while the first page is still on its way.
      if (st.wall || (arriving.current && now - at.open < LOAD_MOST_MS)) at.from = now;
      at.spent = st.spent && !st.wall ? at.spent ?? now : undefined;
      setCover(coverOf(st, { open: now - at.from, ...(at.spent ? { spent: now - at.spent } : {}) }));
      if (!st.done) run("shape");
      t = setTimeout(next, lookEvery(st));
    };
    t = setTimeout(next, lookEvery(sign.current));
    return () => clearTimeout(t);
  }, [p, run, held]);

  // Android draws the keyboard over the app and tells the page nothing of it, so the page gives up the room itself: the field they type in
  // stays above it. The iPhone's web view does this by itself.
  const frame = useRef<View>(null);
  const [under, setUnder] = useState(0);
  const typing = p?.mode === "signin" && Platform.OS === "android";
  useEffect(() => {
    if (!typing) return;
    const show = Keyboard.addListener("keyboardDidShow", (e) => {
      const top = e?.endCoordinates?.screenY;
      if (typeof top === "number") frame.current?.measureInWindow((_x, y, _w, h) => setUnder(Math.max(0, Math.round(y + h - top))));
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => setUnder(0));
    return () => { show.remove(); hide.remove(); };
  }, [typing]);

  // READ: one read, or an error — never a page left open waiting.
  useEffect(() => {
    if (!p || p.mode !== "read" || held) return;
    const t = setTimeout(() => { if (!sent.current) { sent.current = true; fire("onError", "timeout"); } }, READ_GIVE_UP_MS);
    return () => clearTimeout(t);
  }, [p, fire, held]);

  // ACT: look, ask our API, run the one step it answers with, look again. One thing at a time: `phase` says which is going on.
  const turn = useRef<{ phase: "idle" | "look" | "ask" | "over"; timer: ReturnType<typeof setTimeout> | null; fails: number; told: string; signIn: boolean; clear: number }>({ phase: "idle", timer: null, fails: 0, told: "", signIn: false, clear: 0 });
  const lookIn = useCallback((ms: number) => {
    const a = turn.current;
    if (a.phase === "over") return;
    if (a.timer) clearTimeout(a.timer);
    a.phase = "idle";
    a.timer = setTimeout(() => {
      a.phase = "look";
      run("look");
      // The page may be gone by the time it would answer (a press that opened another one).
      a.timer = setTimeout(() => lookIn(0), LOOK_WAIT_MS);
    }, ms);
  }, [run]);
  const onLook = useCallback(async (page: Record<string, unknown>) => {
    const a = turn.current;
    if (!p?.act || a.phase !== "look") return;
    if (a.timer) clearTimeout(a.timer);
    a.timer = null; a.phase = "ask";
    // Signed in on the way, seen gone on two looks running: the account is given the session now, whatever comes of the rest.
    if (page.signIn === true) { a.signIn = true; a.clear = 0; }
    else if (a.signIn) { a.clear += 1; if (a.clear === 2) { signedOut.current = false; void upload(); } }
    try {
      const r = actReplyOf(await callEndpoint("POST", p.act.at, { ...p.act.body, page }));
      if (turn.current.phase !== "ask") return;            // the screen went away while it was asked
      a.fails = 0;
      const said = JSON.stringify(r.view ?? null);
      if (said !== a.told) { a.told = said; if (r.view) fire("onResult", r.view); }
      if (r.over) {
        a.phase = "over";
        // The site may have renewed the session while it was used; the account keeps the renewed one (unless it had none to renew).
        if (!signedOut.current) void upload();
        if (r.complete) fire("onComplete", { site: p.site, url: hereRef.current || p.url });
        return;
      }
      if (r.run) ref.current?.injectJavaScript(wrapScript("did", r.run));
      lookIn(r.wait);
    } catch (e) {
      if (turn.current.phase !== "ask") return;
      a.fails += 1;
      const again = actRetryMs(e, a.fails);
      if (again === null) { a.phase = "over"; fire("onError", (e as { server?: { message?: string } })?.server?.message ?? (e as Error)?.message ?? "failed"); return; }
      lookIn(again);
    }
  }, [p, fire, lookIn, upload]);
  // Told something new to do (what goes with each look changed: "Try again"), it starts over from the page as it stands.
  const doing = p?.act ? JSON.stringify(p.act.body) : "";
  const lookRef = useRef(lookIn);
  lookRef.current = lookIn;
  useEffect(() => {
    const a = turn.current;
    const again = a.phase === "over";
    a.phase = "idle"; a.told = ""; a.fails = 0;
    if (again && doing) lookRef.current(300);
    return () => { if (a.timer) clearTimeout(a.timer); a.timer = null; a.phase = "over"; };
  }, [doing]);

  // What a finished load does: the sign-in looks at the page, a read waits for it to settle.
  const afterLoad = useCallback(() => {
    setLoading(false);
    arriving.current = false;
    // A step's wait goes on across a page load; only a look that was lost with the old page, or none yet, starts one.
    if (p?.mode === "act") { if (turn.current.phase === "look" || (turn.current.phase === "idle" && !turn.current.timer)) lookIn(400); return; }
    if (p?.mode === "read") setTimeout(() => { if (!sent.current) run("read"); }, READ_SETTLE_MS);
    else run("shape");
  }, [p, run, lookIn]);

  const onMessage = useCallback((data: string) => {
    if (!p) return;
    const m = parseSiteMessage(data);
    if (!m) return;
    if (p.mode === "act") {
      if (m.k === "look") void onLook(m.v);
      else if (m.k === "error" && m.kind === "look" && turn.current.phase === "look") lookIn(1500);
      if (m.k !== "store" && m.k !== "stored") return;
    }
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
      const r = signInStep(sign.current, m.v, { ...(p.home ? { home: p.home } : {}), loading: arriving.current && Date.now() - since.current.open < LOAD_MOST_MS });
      sign.current = r.st;
      if (r.st.sawSignIn || r.st.wall) setCover(null);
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
  }, [p, run, fire, here, upload, wants, afterLoad, onLook, lookIn]);

  if (!p) return null;
  const read = p.mode === "read";
  const mayGo = (url: string): boolean => hostAllowed(url, p.hosts) || (letOn.current.length > 0 && hostAllowed(url, letOn.current));
  // They said yes: on to it. What a form was sending cannot be sent again by its address, so the page that sent it is loaded again and sends it.
  const goOn = () => {
    if (!asks) return;
    letOn.current = [...letOn.current, asks.host];
    setAsks(null);
    if (asks.form) ref.current?.reload();
    else ref.current?.injectJavaScript(`location.href=${JSON.stringify(asks.url)};true;`);
  };

  // The site would not open: once more, from the start.
  const openAgain = () => {
    sign.current = freshSignIn(); since.current = { open: Date.now(), from: Date.now() }; arriving.current = true;
    setShut(false); setLoading(true); setCover("finding"); setRound((n) => n + 1);
  };

  const onLoaded = (url: string) => {
    if (held) { openSite(); return; }
    if (p.mode === "signin") sign.current = loadedAgain(sign.current, url);
    // The first page of an origin the account has storage for gets it, then loads again once.
    const mine = wrote.current === "no" ? rowsForOrigin(rows.current, url) : [];
    if (!mine.length) { afterLoad(); return; }
    wrote.current = "asked";
    ref.current?.injectJavaScript(storageWriteScript(new URL(url).origin, mine.map((r): [string, string] => [r[1], r[2]])));
    setTimeout(() => { if (wrote.current === "asked") { wrote.current = "done"; afterLoad(); } }, STORE_WAIT_MS + 500);
  };

  const view = (
    <WebView
      key={round}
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
      // Everything is asked about here. Left to its default, the view hands an address that is not http (intent:, upi:, another app's)
      // to the phone to open before this is asked, so a page could open an app by itself.
      originWhitelist={["*"]}
      onShouldStartLoadWithRequest={(req) => {
        if (req.isTopFrame === false) return /^(?:https?|about|blob|data):/i.test(req.url);
        if (mayGo(req.url)) return true;
        const host = goesOnTo(req.url, { mode: p.mode, signingIn: p.mode === "signin" || turn.current.signIn, let: letOn.current });
        if (host) setAsks({ host, url: req.url, form: req.navigationType === "formsubmit" });
        return false;
      }}
      onNavigationStateChange={(s) => {
        if (!s.url) return;
        setHere(s.url);
        hereRef.current = s.url;
        const h = hostOf(s.url);
        if (h && s.url !== "about:blank" && !seen.current.includes(h) && seen.current.length < 20) seen.current.push(h);
      }}
      onFileDownload={() => { /* nothing is saved from a site */ }}
      // Only the site's own pages are listened to, never a frame of somebody else's in one.
      onMessage={(e) => { if (mayGo(e.nativeEvent.url)) onMessage(e.nativeEvent.data); }}
      onLoadEnd={(e) => onLoaded(e.nativeEvent.url)}
      // Only for a page that did load, where onLoadEnd is for one that failed too.
      onLoad={() => setShut(false)}
      onHttpError={(e) => { if (p.mode === "signin" && e.nativeEvent.url === p.url) sign.current = startGone(sign.current, e.nativeEvent.statusCode); }}
      onError={(e) => {
        if (read && !sent.current) { sent.current = true; fire("onError", "load"); }
        // The browser's own page about it is not something to be shown either.
        else if (p.mode === "signin" && !sign.current.sawSignIn && !LEFT_FOR_ANOTHER.includes(e.nativeEvent.code)) setShut(true);
      }}
      onContentProcessDidTerminate={() => ref.current?.reload()}
      // Android: the page's process is gone and this view with it; one that is not replaced takes the app down.
      onRenderProcessGone={() => setRound((n) => n + 1)}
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
    <View ref={frame} style={[{ flex: 1, overflow: "hidden" }, style, under ? { paddingBottom: under } : null]}>
      {/* The address the page is really at, always: never a surprise what is being typed into. */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 8 }} accessibilityRole="header">
        <Text style={{ color: meta, fontSize: 12 }}>{K.txt("siteView.secure", "Secure")}</Text>
        <Text style={{ color: ink, fontSize: 13, fontWeight: "600" }} numberOfLines={1}>{hostOf(here) || p.site}</Text>
      </View>
      {asks && <SignInGoesOn host={asks.host} onGo={goOn} onNo={() => setAsks(null)} />}
      <View style={{ flex: 1 }}>
        {view}
        {(loading || (cover === "finding" && !asks && !lifted)) && (
          <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center", gap: 14, backgroundColor: "#FFFFFF" }}>
            <ActivityIndicator color={ink} />
            {p.mode === "signin" && <Text style={{ color: meta, fontSize: 14 }}>{K.txt("siteView.finding", "Opening the sign-in page")}</Text>}
          </View>
        )}
        {p.mode === "signin" && shut ? <SiteNowhere site={p.site} why="shut" onPress={openAgain} />
          : cover === "none" && !asks && !lifted ? <SiteNowhere site={p.site} why="none" onPress={() => { setLifted(true); setLoading(false); }} /> : null}
      </View>
    </View>
  );
}
