// node --test --experimental-strip-types src/sdui/components/siteViewCore.test.ts
//
// SiteView: the props it will accept, where the page may go, how a server script is run and answered, what a
// message from the page may say, and the walk to a site's sign-in — including noticing, carefully, that it is done.
import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import {
  ACT_TRIES, CLEAR_LOOKS, COVER_MS, COVER_REST_MS, START_LOOKS, actAtOf, actReplyOf, actRetryMs, cookieBelongs, cookieUrl, coverOf, dedupeCookies, expiryHeaders, freshSignIn, fromLibCookie, holdSource, hostAllowed, lookEvery, mayPut, mergeStorage,
  parseSiteMessage, pressed, probeHosts, readOf, rowsForOrigin, sessionAtOf, sessionOf, signInStep, siteHostsOf, siteViewOf,
  LOADS_AGAIN, loadedAgain, startGone, storageReadScript, storageRowsOf, storageWriteScript, toLibCookie, wrapScript,
  type PageShape, type SignInState, type SiteCookie, type StorageRow,
} from "./siteViewCore.ts";

const SCRIPTS = { shape: "({signIn:false})", findLogin: "({clicked:null})", read: "({text:''})" };
const PROPS = { mode: "signin", url: "https://www.swiggy.com/auth", site: "www.swiggy.com", hosts: ["swiggy.com", "accounts.google.com"], scripts: SCRIPTS };

test("props: a whole one is taken, and anything missing is no SiteView at all", () => {
  assert.deepStrictEqual(siteViewOf(PROPS)?.mode, "signin");
  assert.strictEqual(siteViewOf({ ...PROPS, url: "javascript:alert(1)" }), null);
  assert.strictEqual(siteViewOf({ ...PROPS, mode: "browse" }), null);
  assert.strictEqual(siteViewOf({ ...PROPS, hosts: [] }), null);
  assert.strictEqual(siteViewOf({ ...PROPS, scripts: { ...SCRIPTS, read: "" } }), null);
  assert.strictEqual(siteViewOf({ ...PROPS, hosts: ["swiggy.com", "<script>"] })?.hosts.length, 1);
  assert.strictEqual(siteViewOf({ ...PROPS, home: "https://www.swiggy.com/" })?.home, "https://www.swiggy.com/");
});

test("props: https only, and the page, the name shown and every host are one site (a sign-in may also hand off to Google or Apple)", () => {
  assert.strictEqual(siteViewOf({ ...PROPS, url: "http://www.swiggy.com/auth" }), null, "http is refused");
  assert.strictEqual(siteViewOf({ ...PROPS, home: "http://www.swiggy.com/" })?.home, undefined, "an http home is dropped");
  assert.strictEqual(siteViewOf({ ...PROPS, home: "https://bank.example/" })?.home, undefined, "a home on another site is dropped");
  // A read of one site's page with another site's hosts: the injected script would run in the bank's signed-in session.
  const READ = { mode: "read", url: "https://bank.example/", site: "shop.example", hosts: ["bank.example"], scripts: SCRIPTS };
  assert.strictEqual(siteViewOf(READ), null, "the name shown is not the page's site");
  assert.strictEqual(siteViewOf({ ...READ, site: "bank.example", url: "https://shop.example/" }), null, "the page is not on its hosts");
  assert.strictEqual(siteViewOf({ ...PROPS, hosts: ["swiggy.com", "mail.google.com"] }), null, "a host that is neither the site nor a sign-in hand-off");
  assert.strictEqual(siteViewOf({ mode: "read", url: "https://www.swiggy.com/orders", site: "swiggy.com", hosts: ["swiggy.com", "accounts.google.com"], scripts: SCRIPTS }), null, "a read never hands off");
  assert.strictEqual(siteViewOf({ ...PROPS, url: "https://www.swiggy.co.in/", site: "www.swiggy.co.in", hosts: ["co.in"] }), null, "a public suffix is not a site");
  assert.strictEqual(siteViewOf({ ...PROPS, hosts: ["com"] }), null);
  // What the server sends today still opens.
  assert.ok(siteViewOf({ mode: "read", url: "https://www.swiggy.com/orders", site: "swiggy.com", hosts: ["swiggy.com"], scripts: SCRIPTS }));
  assert.ok(siteViewOf({ ...PROPS, hosts: ["swiggy.com", "accounts.google.com", "appleid.apple.com"] }));
  assert.ok(siteViewOf({ ...PROPS, hosts: ["swiggy.com", "www.facebook.com", "m.facebook.com"] }));
  assert.equal(siteViewOf({ ...PROPS, hosts: ["swiggy.com", "l.facebook.com"] }), null);
  assert.equal(siteViewOf({ ...PROPS, mode: "read", hosts: ["swiggy.com", "www.facebook.com"] }), null);
  assert.ok(siteViewOf({ mode: "read", url: "https://www.flipkart.co.in/x", site: "flipkart.co.in", hosts: ["flipkart.co.in"], scripts: SCRIPTS }));
  assert.ok(!hostAllowed("http://www.swiggy.com/", ["swiggy.com"]), "the page may not go to http either");
});

test("where the page may go: the site and its sign-in hand-offs, and nowhere else", () => {
  const h = ["swiggy.com", "accounts.google.com"];
  assert.ok(hostAllowed("https://www.swiggy.com/auth", h));
  assert.ok(hostAllowed("https://swiggy.com/", h));
  assert.ok(hostAllowed("https://accounts.google.com/o/oauth2", h));
  assert.ok(hostAllowed("about:blank", h));
  // The tricks this is here for.
  assert.ok(!hostAllowed("https://swiggy.com.evil.net/", h));
  assert.ok(!hostAllowed("https://evilswiggy.com/", h));
  assert.ok(!hostAllowed("file:///etc/passwd", h));
  assert.ok(!hostAllowed("intent://x", h));
  assert.ok(!hostAllowed("not a url", h));
});

test("a server script is run as an expression and answers with its kind", () => {
  const js = wrapScript("shape", "({signIn:true})");
  const posted: string[] = [];
  // Run it the way the WebView would, with the bridge it posts to.
  new Function("window", js)({ ReactNativeWebView: { postMessage: (s: string) => posted.push(s) } });
  assert.deepStrictEqual(JSON.parse(posted[0]!), { k: "shape", v: { signIn: true } });
  // One that throws says so, rather than going quiet.
  const bad: string[] = [];
  new Function("window", wrapScript("read", "(function(){throw new Error('nope')})()"))({ ReactNativeWebView: { postMessage: (s: string) => bad.push(s) } });
  assert.deepStrictEqual(JSON.parse(bad[0]!), { k: "read", e: "nope" });
  assert.ok(js.endsWith("true;"));
});

test("messages from the page are checked: unknown kinds and oversized ones go nowhere", () => {
  assert.deepStrictEqual(parseSiteMessage(JSON.stringify({ k: "shape", v: { url: "u", title: "t", signIn: 1, loginLink: true } })),
    { k: "shape", v: { url: "u", title: "t", signIn: false, loginLink: true } });
  assert.deepStrictEqual(parseSiteMessage(JSON.stringify({ k: "login", v: { clicked: "Sign in" } })), { k: "login", v: { clicked: "Sign in" } });
  assert.deepStrictEqual(parseSiteMessage(JSON.stringify({ k: "read", e: "boom" })), { k: "error", kind: "read", message: "boom" });
  assert.strictEqual(parseSiteMessage(JSON.stringify({ k: "token", v: { token: "x" } })), null);
  assert.strictEqual(parseSiteMessage("x".repeat(200_000)), null);
  assert.strictEqual(parseSiteMessage("{not json"), null);
});

test("a read is held to what the server accepts", () => {
  const r = readOf({ url: "u", title: "t", text: "w".repeat(30_000), elements: [{ id: "e1", role: "link", label: "Track" }, { role: "x" }, null] });
  assert.strictEqual(r.text.length, 20_000);
  assert.deepStrictEqual(r.elements, [{ id: "e1", role: "link", label: "Track" }]);
});

// ------------------------------------------------------------------ the walk to the sign-in

const at = (url: string, o: Partial<PageShape> = {}): PageShape => ({ url, title: "", signIn: false, loginLink: false, ...o });
function walk(steps: PageShape[], st: SignInState = freshSignIn()) {
  const nexts: string[] = [];
  for (const s of steps) { const r = signInStep(st, s); st = r.st; nexts.push(r.next); }
  return { st, nexts };
}

test("a start that is already the sign-in: wait for them, and notice when they are through", () => {
  // swiggy.com/auth, as it really answered: the form straight away.
  const { nexts } = walk([
    at("https://www.swiggy.com/auth", { signIn: true }),
    at("https://www.swiggy.com/auth", { signIn: true }),       // typing the number, then the code
    at("https://www.swiggy.com/", { loginLink: false }),       // through: one quiet look...
    at("https://www.swiggy.com/", { loginLink: false }),       // ...and a second, so it counts
  ]);
  assert.deepStrictEqual(nexts, ["wait", "wait", "wait", "signedIn"]);
});

test("a home page with a 'Sign in' on it: press it once, then wait for the drawer", () => {
  // bluedart, as it really went: its /login was not a sign-in, its home has a "Sign in" that opens one.
  const { nexts } = walk([at("https://www.bluedart.com/", { loginLink: true }), at("https://www.bluedart.com/", { loginLink: true }), at("https://www.bluedart.com/#login", { signIn: true })]);
  assert.deepStrictEqual(nexts, ["findLogin", "wait", "wait"]);
});

test("nothing to press at the start: try the site's home once, and then there is nothing more to press", () => {
  // amazon's old /ap/signin, as it really answered: a 404 with nothing to press on it.
  let st = freshSignIn();
  st = signInStep(st, at("https://www.amazon.in/ap/signin")).st;
  let r = pressed(st, null, "https://www.amazon.in/ap/signin", "https://www.amazon.in/");
  assert.strictEqual(r.next, "goHome");
  // And at home, still nothing: no third place to try.
  st = signInStep(r.st, at("https://www.amazon.in/")).st;
  r = pressed(st, null, "https://www.amazon.in/", "https://www.amazon.in/");
  assert.strictEqual(r.next, "wait");
  assert.strictEqual(pressed(st, "Sign in", "https://www.amazon.in/", "https://www.amazon.in/").next, "wait");
});

// Straight to the sign-in: a start that is one, but draws its form a moment after it loads (Netflix, Myntra), and a page covered till it is there.
const HOME = "https://www.netflix.com/", LOGIN = "https://www.netflix.com/login";
test("a sign-in's own address is given the time to draw its form, and is never left for the site's home meanwhile", () => {
  let st = freshSignIn();
  for (let i = 0; i < 4; i++) { const r = signInStep(st, at(LOGIN), { home: HOME }); assert.strictEqual(r.next, "wait"); st = r.st; }
  const r = signInStep(st, at(LOGIN, { signIn: true }), { home: HOME });
  assert.ok(r.st.sawSignIn && !r.st.pressedOn.length && !r.st.wentHome);
});

test("on a slow line the time it gets starts once it has loaded", () => {
  let st = freshSignIn();
  for (let i = 0; i < 20; i++) st = signInStep(st, at(LOGIN), { home: HOME, loading: true }).st;
  assert.strictEqual(st.startLooks, 0);
  assert.strictEqual(signInStep(st, at(LOGIN, { loginLink: true }), { home: HOME, loading: true }).next, "findLogin");
});

test("a start that shows nothing in all that time is not one: the way in is looked for, then the site's home", () => {
  let st = freshSignIn();
  for (let i = 0; i < START_LOOKS; i++) st = signInStep(st, at(LOGIN), { home: HOME }).st;
  let r = signInStep(st, at(LOGIN), { home: HOME });
  assert.strictEqual(r.next, "findLogin");
  r = pressed(r.st, null, LOGIN, HOME);
  assert.strictEqual(r.next, "goHome");
  // At home there is nothing to wait for: its "Sign in" is pressed at the first look.
  assert.strictEqual(signInStep(r.st, at(HOME), { home: HOME }).next, "findLogin");
});

test("no waiting where there is a 'Sign in' to press, on the home page itself, or where the site says the page is gone", () => {
  assert.strictEqual(signInStep(freshSignIn(), at(LOGIN, { loginLink: true }), { home: HOME }).next, "findLogin");
  assert.strictEqual(signInStep(freshSignIn(), at(HOME), { home: HOME }).next, "findLogin");
  assert.strictEqual(signInStep(startGone(freshSignIn(), 404), at(LOGIN), { home: HOME }).next, "findLogin");
  // A door shut on a stranger (403) is often the sign-in drawing itself after a check.
  assert.strictEqual(signInStep(startGone(freshSignIn(), 403), at(LOGIN), { home: HOME }).next, "wait");
});

test("sign-in: a page that loads again at the same address is asked again, a few times, and never once a sign-in was there", () => {
  const front = { url: "https://www.licious.in/", title: "Meat", signIn: false, loginLink: false };
  const first = signInStep(freshSignIn(), front);
  assert.strictEqual(first.next, "findLogin");
  // Not while it is only being looked at.
  assert.strictEqual(signInStep(first.st, front).next, "wait");
  // "Continue on web" was pressed, and the same address came up anew.
  let st = loadedAgain(first.st, "https://www.licious.in/#top");
  assert.strictEqual(signInStep(st, front).next, "findLogin");
  st = freshSignIn();
  let asked = 0;
  for (let i = 0; i < 10; i++) { const r = signInStep(st, front); if (r.next === "findLogin") asked++; st = loadedAgain(r.st, front.url); }
  assert.strictEqual(asked, 1 + LOADS_AGAIN);
  // Another page, or one with a sign-in seen, is left as it is.
  assert.strictEqual(loadedAgain(first.st, "https://www.licious.in/account"), first.st);
  const seen = signInStep(first.st, { ...front, signIn: true }).st;
  assert.strictEqual(loadedAgain(seen, front.url), seen);
});

test("the page is covered until its sign-in is there, and a site without one is said to have none, not shown", () => {
  const st = freshSignIn();
  assert.strictEqual(coverOf(st, { open: 0 }), "finding");
  assert.strictEqual(coverOf(st, { open: COVER_MS - 1 }), "finding");
  assert.strictEqual(coverOf(st, { open: COVER_MS }), "none");
  const spent = pressed({ ...st, wentHome: true }, null, HOME, HOME).st;
  assert.ok(spent.spent);
  assert.strictEqual(coverOf(spent, { open: 1000, spent: 0 }), "finding");
  assert.strictEqual(coverOf(spent, { open: 6000, spent: COVER_REST_MS }), "none");
  assert.ok(!pressed(spent, "Sign in", HOME, HOME).st.spent);
  // One that turns up late is shown, whatever was said by then.
  assert.strictEqual(coverOf(signInStep(spent, at(HOME, { signIn: true }), { home: HOME }).st, { open: COVER_MS * 2, spent: COVER_REST_MS * 2 }), null);
  // Looked at quickly while they wait, calmly while they type: "gone" is still two looks a couple of seconds apart.
  assert.ok(lookEvery(st) < 1000 && lookEvery({ ...st, sawSignIn: true }) === 2000);
});

test("a check for people is theirs to pass: it is shown, the walk goes on after it, and after a sign-in it is a part of it", () => {
  let st = signInStep(freshSignIn(), at(HOME, { wall: true }), { home: HOME }).st;
  assert.ok(st.wall && !st.pressedOn.length);
  assert.strictEqual(coverOf(st, { open: COVER_MS * 2 }), null);
  const r = signInStep(st, at(HOME), { home: HOME });
  assert.ok(!r.st.wall);
  assert.strictEqual(r.next, "findLogin");
  assert.strictEqual(coverOf(r.st, { open: 0 }), "finding");
  st = { ...freshSignIn(), sawSignIn: true };
  for (let i = 0; i < 5; i++) { const w = signInStep(st, at(HOME, { wall: true }), { home: HOME }); st = w.st; assert.strictEqual(w.next, "wait"); }
  assert.ok(!st.done);
});

test("signed in there already, from another time: they are through, on two looks, and not told that it has no sign-in", () => {
  const { nexts, st } = walk([at(HOME, { inside: true }), at(HOME, { inside: true })]);
  assert.deepStrictEqual(nexts, ["wait", "signedIn"]);
  assert.strictEqual(coverOf(st, { open: COVER_MS }), null);
  // One look is a page on its way to somewhere else.
  assert.ok(!walk([at(HOME, { inside: true }), at(HOME), at(HOME, { inside: true })]).nexts.includes("signedIn"));
});

test("what the server's look says of a check and of a way out is read, and only as yes", () => {
  const said = (v: object) => (parseSiteMessage(JSON.stringify({ k: "shape", v: { url: HOME, title: "", ...v } })) as { v: PageShape }).v;
  assert.deepStrictEqual(said({ wall: true, inside: true }), { url: HOME, title: "", signIn: false, loginLink: false, wall: true, inside: true });
  assert.deepStrictEqual(said({ wall: "x", inside: 1 }), { url: HOME, title: "", signIn: false, loginLink: false });
});

// THE GUARD. A page part way through loading looks like nothing — no sign-in, no "Sign in" link — and calling that
// "signed in" would tell the server a person is connected who has done nothing at all.
test("never 'signed in' without a sign-in having been on screen first", () => {
  const { nexts, st } = walk(Array.from({ length: 6 }, () => at("https://www.swiggy.com/")));
  assert.ok(!nexts.includes("signedIn"));
  assert.ok(!st.done);
});

test("one quiet look is not enough: the blink between a number and its code does not count", () => {
  const { nexts } = walk([
    at("https://x.com/auth", { signIn: true }),
    at("https://x.com/auth"),                    // the form re-draws for the code: a single gap
    at("https://x.com/auth", { signIn: true }),  // and it is back
    at("https://x.com/"),
  ]);
  assert.ok(!nexts.includes("signedIn"));
  assert.strictEqual(CLEAR_LOOKS, 2);
});

test("a page still offering 'Sign in' is not signed in, however long the form has been gone", () => {
  const { nexts } = walk([at("https://x.com/auth", { signIn: true }), at("https://x.com/", { loginLink: true }), at("https://x.com/", { loginLink: true }), at("https://x.com/", { loginLink: true })]);
  assert.ok(!nexts.includes("signedIn"));
});

test("once signed in it stays done, whatever the page does next", () => {
  const { st } = walk([at("u", { signIn: true }), at("v"), at("v")]);
  assert.ok(st.done);
  assert.strictEqual(signInStep(st, at("u", { signIn: true })).next, "wait");
});

test("a read that says the page has not drawn yet is a wait, not an empty read (SiteViewWait)", () => {
  assert.deepStrictEqual(parseSiteMessage(JSON.stringify({ k: "read", v: { wait: true } })), { k: "wait" });
  const r = parseSiteMessage(JSON.stringify({ k: "read", v: { url: "https://www.swiggy.com/my-account/orders", title: "t", text: "₹240 Reorder" } }));
  assert.strictEqual(r?.k, "read");
});


// ------------------------------------------------------------------ the account's session

const NOW = 1_800_000_000;
const SITE = ["swiggy.com"];
const ck = (o: Partial<SiteCookie> = {}): SiteCookie => ({ name: "sid", value: "abc", domain: ".swiggy.com", path: "/", ...o });

test("session.at: a path on our API and nothing else", () => {
  assert.strictEqual(sessionAtOf({ at: "/v1/sites/swiggy.com/session" }), "/v1/sites/swiggy.com/session");
  assert.strictEqual(siteViewOf({ ...PROPS, session: { at: "/v1/sites/x/session" } })?.session?.at, "/v1/sites/x/session");
  for (const bad of ["https://evil.example/v1/x", "//evil.example/v1/x", "/v2/x", "v1/x", "/v1/../admin", "/v1/a//b", "/v1/%2e%2e/x", "/v1/a%2Fb", "/v1/a\\b", "/v1/a b", "/v1/a@b", "/v1/a\n", "", 7, null, undefined]) {
    assert.strictEqual(sessionAtOf({ at: bad }), undefined, String(bad));
  }
  assert.strictEqual(sessionAtOf(undefined), undefined);
  assert.strictEqual(siteViewOf({ ...PROPS, session: { at: "https://evil.example/" } })?.session, undefined, "a bad path is no session, the SiteView still draws");
  assert.strictEqual(siteViewOf(PROPS)?.session, undefined);
});

test("the hand-offs are not the site: Google's and Apple's cookies are never kept or sent", () => {
  assert.deepStrictEqual(siteHostsOf({ hosts: ["swiggy.com", "accounts.google.com", "appleid.apple.com", "www.facebook.com", "m.facebook.com", "login.microsoftonline.com", "okta.com"] }), ["swiggy.com"]);
  // Unless the site is one of them: its own session is the one that is kept.
  assert.deepStrictEqual(siteHostsOf({ site: "github.com", hosts: ["github.com", "accounts.google.com", "gitlab.com"] }), ["github.com"]);
  assert.deepStrictEqual(siteHostsOf({ site: "amazon.in", hosts: ["amazon.in", "www.amazon.in", "www.amazon.com"] }), ["amazon.in", "www.amazon.in"]);
  assert.deepStrictEqual(siteHostsOf({ site: "acme.okta.com", hosts: ["acme.okta.com", "okta.com", "github.com"] }), ["acme.okta.com"]);
});

test("a cookie belongs to the site, a subdomain of it, or the parent the site owns, and nothing else", () => {
  assert.ok(cookieBelongs(".swiggy.com", SITE));
  assert.ok(cookieBelongs("www.swiggy.com", SITE));
  assert.ok(cookieBelongs("swiggy.com", ["www.swiggy.com"]), "the parent a site owns");
  assert.ok(!cookieBelongs(".com", ["swiggy.com"]), "a public suffix is nobody's");
  assert.ok(!cookieBelongs(".co.in", ["flipkart.co.in"]));
  assert.ok(!cookieBelongs("evilswiggy.com", SITE));
  assert.ok(!cookieBelongs("swiggy.com.evil.example", SITE));
  assert.ok(!cookieBelongs(".google.com", SITE));
  assert.ok(!cookieBelongs("", SITE));
  assert.ok(!cookieBelongs(undefined, SITE));
});

test("probe hosts: the site's, the page's, where it went, and www. of each, shortest first, only under the site", () => {
  assert.deepStrictEqual(probeHosts(SITE, "https://www.swiggy.com/auth"), ["swiggy.com", "www.swiggy.com"]);
  assert.deepStrictEqual(probeHosts(SITE, "https://www.swiggy.com/", ["api.swiggy.com", "evil.example"]), ["swiggy.com", "api.swiggy.com", "www.swiggy.com", "www.api.swiggy.com"]);
  assert.deepStrictEqual(probeHosts(["flipkart.co.in"], "https://www.flipkart.co.in/"), ["flipkart.co.in", "www.flipkart.co.in"]);
  assert.deepStrictEqual(probeHosts(SITE, "not a url"), ["swiggy.com", "www.swiggy.com"]);
});

test("a cookie from the library, as the server keeps it: expires in seconds, session cookies stay session, expired ones are skipped", () => {
  const lib = { name: "sid", value: "abc", domain: ".swiggy.com", path: "/a", secure: true, httpOnly: true, sameSite: "lax", expires: "2027-06-15T08:00:00.000Z" };
  assert.deepStrictEqual(fromLibCookie(lib, "swiggy.com", NOW), { name: "sid", value: "abc", domain: ".swiggy.com", path: "/a", secure: true, httpOnly: true, sameSite: "lax", expires: Date.parse("2027-06-15T08:00:00.000Z") / 1000 });
  const session = fromLibCookie({ name: "s", value: "1", domain: "www.swiggy.com", path: "/" }, "x.com", NOW);
  assert.strictEqual(session?.expires, undefined, "no expiry = a session cookie");
  assert.strictEqual(fromLibCookie({ ...lib, expires: "2020-01-01T00:00:00.000Z" }, "swiggy.com", NOW), null, "already expired");
  assert.strictEqual(fromLibCookie({ ...lib, expires: "not a date" }, "swiggy.com", NOW)?.expires, undefined, "an unreadable date is a session cookie");
  // Android's store may give name and value alone: the address it was asked at labels it.
  assert.deepStrictEqual(fromLibCookie({ name: "a", value: "b" }, "www.swiggy.com", NOW), { name: "a", value: "b", domain: "www.swiggy.com", path: "/" });
  for (const bad of [null, "x", { value: "v" }, { name: "bad name", value: "v" }, { name: "n", value: "a;b" }, { name: "n", value: "a\nb" }, { name: "n", value: 4 }, { name: "n", value: "v", domain: "<x>" }]) {
    assert.strictEqual(fromLibCookie(bad, "swiggy.com", NOW), null, JSON.stringify(bad));
  }
});

test("a cookie to the library: the url is https://domain+path, the domain keeps its dot, expires is an ISO string, expired is skipped", () => {
  const m = toLibCookie(ck({ path: "/app", expires: 1_900_000_000, secure: true, httpOnly: true, sameSite: "strict" }), NOW);
  assert.strictEqual(m?.url, "https://swiggy.com/app");
  assert.deepStrictEqual(m?.cookie, { name: "sid", value: "abc", domain: ".swiggy.com", path: "/app", expires: "2030-03-17T17:46:40.000Z", secure: true, httpOnly: true, sameSite: "strict" });
  assert.strictEqual(cookieUrl({ domain: ".swiggy.com", path: "/" }), "https://swiggy.com/");
  assert.strictEqual(toLibCookie(ck(), NOW)?.cookie.expires, undefined, "a session cookie has no expires");
  assert.strictEqual(toLibCookie(ck({ expires: NOW - 1 }), NOW), null);
  assert.strictEqual(toLibCookie(ck({ expires: NOW }), NOW), null);
  assert.strictEqual(toLibCookie(ck({ expires: 1e15 }), NOW)?.cookie.expires, "9999-12-31T23:59:59.000Z", "clamped to a date a store can write");
  assert.strictEqual(toLibCookie(ck({ sameSite: "none" }), NOW)?.cookie.sameSite, undefined, "none without secure would be refused");
  assert.strictEqual(toLibCookie(ck({ sameSite: "none", secure: true }), NOW)?.cookie.sameSite, "none");
  for (const bad of [ck({ name: "a b" }), ck({ value: "a;b" }), ck({ path: "x" }), ck({ domain: "" }), ck({ domain: "a b.com" }), ck({ expires: Number.NaN })]) {
    assert.strictEqual(toLibCookie(bad, NOW), null, JSON.stringify(bad));
  }
});

test("a cookie goes both ways without changing", () => {
  const c = ck({ expires: 1_900_000_000, secure: true, httpOnly: true, sameSite: "lax", path: "/x" });
  const m = toLibCookie(c, NOW)!;
  assert.deepStrictEqual(fromLibCookie(m.cookie, "swiggy.com", NOW), c);
});

test("one cookie per name, domain and path", () => {
  const list = [ck(), ck({ value: "second" }), ck({ path: "/a" }), ck({ domain: "www.swiggy.com" }), ck({ domain: "SWIGGY.com" })];
  assert.deepStrictEqual(dedupeCookies(list).map((c) => `${c.domain}${c.path}`), [".swiggy.com/", ".swiggy.com/a", "www.swiggy.com/"].map((x) => x), "the leading dot and case do not make a second cookie");
});

test("deleting a cookie by overwriting it: host-only and each domain level the site could own, never a public suffix", () => {
  const h = expiryHeaders("www.swiggy.com", "sid");
  assert.strictEqual(h[0], "sid=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; Path=/");
  assert.deepStrictEqual(h.slice(1).map((x) => x.split("Domain=")[1]), ["www.swiggy.com", "swiggy.com"]);
  assert.ok(expiryHeaders("shop.flipkart.co.in", "a").every((x) => !/Domain=(co\.in|in)$/.test(x)));
  assert.deepStrictEqual(expiryHeaders("swiggy.com", "bad name"), []);
});

test("the server's answer: only this site's cookies are kept, a refused list is a bad answer, and storage is held to the site's origins", () => {
  const good = ck({ name: "a" });
  const other = ck({ name: "b", domain: ".bank.example" });
  const s = sessionOf({ cookies: [good, other], storage: [["https://www.swiggy.com", "k", "v"], ["https://bank.example", "k", "v"]] }, SITE, NOW);
  assert.deepStrictEqual(s?.cookies.map((c) => c.name), ["a"], "a cookie for another site is never set");
  assert.deepStrictEqual(s?.storage, [["https://www.swiggy.com", "k", "v"]]);
  assert.strictEqual(sessionOf({ cookies: [other], storage: [] }, SITE, NOW), null, "all refused is not an empty account");
  assert.deepStrictEqual(sessionOf({ cookies: [], storage: [] }, SITE, NOW), { cookies: [], storage: [] }, "an empty one is empty");
  assert.strictEqual(sessionOf({ storage: [] }, SITE, NOW), null);
  assert.strictEqual(sessionOf("oops", SITE, NOW), null);
  assert.strictEqual(sessionOf(null, SITE, NOW), null);
  assert.deepStrictEqual(sessionOf({ cookies: [ck({ expires: NOW - 5 })].concat(good), storage: [] }, SITE, NOW)?.cookies.length, 1, "an expired cookie is dropped");
  assert.strictEqual(sessionOf({ cookies: new Array(1000).fill(good), storage: [] }, SITE, NOW)?.cookies.length, 300, "capped");
});

test("storage rows: https origins of the site only, exact origin form, sizes held", () => {
  const rows = storageRowsOf([
    ["https://www.swiggy.com", "k", "v"], ["http://www.swiggy.com", "k", "v"], ["https://www.swiggy.com/path", "k", "v"],
    ["https://evil.example", "k", "v"], ["https://www.swiggy.com", "", "v"], ["https://www.swiggy.com", "k", "x".repeat(8193)],
    ["https://www.swiggy.com", "k", "x".repeat(8192)], ["https://www.swiggy.com", "k"], "no", ["https://www.swiggy.com", 1, 2],
  ], SITE);
  assert.strictEqual(rows.length, 2);
  assert.strictEqual(rows[1][2].length, 8192);
  assert.deepStrictEqual(storageRowsOf("nope", SITE), []);
});

test("only the loaded page's own origin gets its rows", () => {
  const rows: StorageRow[] = [["https://www.swiggy.com", "a", "1"], ["https://swiggy.com", "b", "2"], ["https://www.swiggy.com", "c", "3"]];
  assert.deepStrictEqual(rowsForOrigin(rows, "https://www.swiggy.com/some/page?x=1").map((r) => r[1]), ["a", "c"]);
  assert.deepStrictEqual(rowsForOrigin(rows, "https://swiggy.com/").map((r) => r[1]), ["b"]);
  assert.deepStrictEqual(rowsForOrigin(rows, "http://www.swiggy.com/"), [], "another scheme is another origin");
  assert.deepStrictEqual(rowsForOrigin(rows, "https://www.swiggy.com.evil.example/"), []);
  assert.deepStrictEqual(rowsForOrigin(rows, "about:blank"), []);
  assert.deepStrictEqual(rowsForOrigin(rows, "garbage"), []);
});

test("the storage scripts: valid JavaScript, the write checks the origin itself, the read is capped, and a hostile value cannot break out", () => {
  const evil = "\"});alert(1);({\"";
  const w = storageWriteScript("https://www.swiggy.com", [["k", evil], ["a\u2028b", "line\nbreak"]]);
  new Function(w);
  assert.ok(w.includes('"https://www.swiggy.com"') && w.includes("location.origin===o"));
  assert.ok(w.includes('"stored"') && w.endsWith("true;"));
  assert.ok(!w.includes("\n"), "one line");
  const r = storageReadScript();
  new Function(r);
  assert.ok(r.includes("rows.length<200") && r.includes("<=8192") && r.includes("<=256") && r.endsWith("true;"));
  // Run the write against a stand-in page and see what lands.
  const stored: Record<string, string> = {};
  const posts: string[] = [];
  const page = (origin: string) => new Function("location", "localStorage", "window", w)({ origin }, { setItem: (k: string, v: string) => { stored[k] = v; } }, { ReactNativeWebView: { postMessage: (m: string) => posts.push(m) } });
  page("https://other.example");
  assert.deepStrictEqual(Object.keys(stored), [], "the page moved: nothing is written into another origin");
  assert.strictEqual(parseSiteMessage(posts[0]) && (parseSiteMessage(posts[0]) as { n: number }).n, 0);
  page("https://www.swiggy.com");
  assert.strictEqual(stored.k, evil);
  assert.strictEqual((parseSiteMessage(posts[1]) as { n: number }).n, 2);
});

test("the storage read, run on a stand-in page: its rows, the origin, and nothing over the caps", () => {
  const data: Record<string, string> = { a: "1", big: "x".repeat(8193), ok: "y".repeat(8192) };
  for (let i = 0; i < 300; i++) data[`k${i}`] = "v";
  const keys = Object.keys(data);
  const ls = { get length() { return keys.length; }, key: (i: number) => keys[i] ?? null, getItem: (k: string) => data[k] ?? null };
  const posts: string[] = [];
  new Function("window", "location", storageReadScript().replace("window.localStorage", "window.localStorage"))({ localStorage: ls, ReactNativeWebView: { postMessage: (m: string) => posts.push(m) } }, { origin: "https://www.swiggy.com" });
  const m = parseSiteMessage(posts[0]);
  assert.strictEqual(m?.k, "store");
  if (m?.k !== "store") return;
  assert.strictEqual(m.v.origin, "https://www.swiggy.com");
  assert.strictEqual(m.v.rows.length, 200);
  assert.ok(!m.v.rows.some((r) => r[0] === "big"), "a value over 8192 is left out");
  assert.ok(m.v.rows.some((r) => r[0] === "ok"));
});

test("a long storage dump is accepted, but only as a storage dump; a page cannot send another kind that long", () => {
  const rows = Array.from({ length: 75 }, (_, i) => [`k${i}`, "z".repeat(5000)]);
  const dump = JSON.stringify({ k: "store", v: { origin: "https://www.swiggy.com", rows } });
  assert.ok(dump.length > 120_000);
  const m = parseSiteMessage(dump);
  assert.strictEqual(m?.k === "store" && m.v.rows.length, 75);
  assert.strictEqual(parseSiteMessage(JSON.stringify({ k: "read", v: { text: "z".repeat(130_000) } })), null);
  assert.strictEqual(parseSiteMessage("x".repeat(1_300_000)), null);
  const huge = parseSiteMessage(JSON.stringify({ k: "store", v: { origin: "https://a.example", rows: Array.from({ length: 140 }, (_, i) => [`k${i}`, "z".repeat(8000)]) } }));
  assert.ok(huge?.k === "store" && huge.v.rows.length === 49, "capped by the total, 400 000 characters");
  assert.deepStrictEqual(parseSiteMessage(JSON.stringify({ k: "stored", v: { n: 3 } })), { k: "stored", n: 3 });
  assert.deepStrictEqual(parseSiteMessage(JSON.stringify({ k: "stored", v: { n: "x" } })), { k: "stored", n: 0 });
});

test("what is sent as storage: the account's other origins stay, this origin is replaced, and a dump that failed changes nothing", () => {
  const had: StorageRow[] = [["https://www.swiggy.com", "old", "1"], ["https://swiggy.com", "other", "2"]];
  assert.deepStrictEqual(mergeStorage(had, null, SITE), had, "the page did not answer: the account's rows go back as they were");
  assert.deepStrictEqual(mergeStorage(had, { origin: "https://www.swiggy.com", rows: [["new", "9"]] }, SITE), [["https://swiggy.com", "other", "2"], ["https://www.swiggy.com", "new", "9"]]);
  assert.deepStrictEqual(mergeStorage(had, { origin: "https://www.swiggy.com", rows: [] }, SITE), [["https://swiggy.com", "other", "2"]], "an origin that now holds nothing is emptied");
  assert.deepStrictEqual(mergeStorage(had, { origin: "https://evil.example", rows: [["x", "y"]] }, SITE), had, "an origin that is not the site's is not sent");
});

test("a PUT is never an empty cookie list", () => {
  assert.strictEqual(mayPut([]), false);
  assert.strictEqual(mayPut([ck()]), true);
});

test("the hold: an empty page given as text on the iPhone, about:blank as an address everywhere else", () => {
  assert.deepStrictEqual(holdSource("ios"), { html: "" });
  assert.strictEqual("uri" in holdSource("ios"), false, "the iPhone is never handed an address for the hold");
  assert.deepStrictEqual(holdSource("android"), { uri: "about:blank" });
  assert.deepStrictEqual(holdSource("web"), { uri: "about:blank" });
});

test("the view gives the web view the hold, never about:blank as an address", () => {
  const src = fs.readFileSync(new URL("./SiteView.tsx", import.meta.url)).toString();
  assert.ok(src.includes("holdSource(Platform.OS)"));
  assert.ok(!src.includes("source={{ uri }}"));
});

// ------------------------------------------------------------------ doing a thing on the site

const ACT = { ...PROPS, mode: "act", url: "https://www.swiggy.com/", act: { at: "/v1/botsapp/bots/sites/act/step", body: { t: "abc.def" } } };

test("act: a site, somewhere on our own API to ask, and nothing drawn without it", () => {
  const p = siteViewOf(ACT);
  assert.strictEqual(p?.mode, "act");
  assert.deepStrictEqual(p?.act, { at: "/v1/botsapp/bots/sites/act/step", body: { t: "abc.def" } });
  assert.ok(siteViewOf({ ...ACT, hosts: ["swiggy.com", "accounts.google.com"] }), "a sign-in in the middle may hand off");
  assert.strictEqual(siteViewOf({ ...ACT, act: undefined }), null);
  for (const at of ["https://evil.example/v1/x", "/v1/../admin", "//evil.example", "/v2/x", "/v1/a@b"]) assert.strictEqual(siteViewOf({ ...ACT, act: { at } }), null, at);
  assert.strictEqual(siteViewOf({ ...ACT, hosts: ["swiggy.com", "bank.example"] }), null);
  assert.strictEqual(siteViewOf(PROPS)?.act, undefined, "a sign-in carries none");
});

test("act: only plain fields go beside the look, and never one that would stand in for it", () => {
  assert.deepStrictEqual(actAtOf({ at: "/v1/x", body: { t: "a", page: "fake", o: { a: 1 }, n: 2, b: true, long: "x".repeat(9000) } })?.body, { t: "a", n: 2, b: true });
});

test("act: a look comes back whole, however long the page; nothing else may be that long", () => {
  const v = { snap: "a1", url: "https://www.swiggy.com/", text: "x".repeat(200_000), things: [] };
  const m = parseSiteMessage(JSON.stringify({ k: "look", v }));
  assert.ok(m && m.k === "look" && (m.v.text as string).length === 200_000);
  assert.strictEqual(parseSiteMessage(JSON.stringify({ k: "read", v })), null);
  assert.strictEqual(parseSiteMessage(JSON.stringify({ k: "look", v: { ...v, text: "x".repeat(500_000) } })), null);
  assert.strictEqual(parseSiteMessage(JSON.stringify({ k: "look", v: { url: 4 } })), null);
  assert.deepStrictEqual(parseSiteMessage('{"k":"did","v":{"ok":true}}'), { k: "did" });
  assert.deepStrictEqual(parseSiteMessage('{"k":"look","e":"boom"}'), { k: "error", kind: "look", message: "boom" });
});

test("act: the server's answer, held to sensible waits; anything else is a wait and never a step", () => {
  assert.deepStrictEqual(actReplyOf({ view: { line: "a" }, wait: 1300, run: "1+1" }), { view: { line: "a" }, wait: 1300, over: false, complete: false, run: "1+1" });
  assert.strictEqual(actReplyOf({ wait: 1 }).wait, 200);
  assert.strictEqual(actReplyOf({ wait: 1e9 }).wait, 15_000);
  assert.strictEqual(actReplyOf({ over: true, complete: true, run: "1" }).run, undefined, "nothing is run once it is over");
  assert.strictEqual(actReplyOf({ complete: true }).complete, false);
  for (const bad of [null, "x", 4, { run: 7 }, { run: "" }, { run: "x".repeat(30_000) }]) assert.strictEqual(actReplyOf(bad).run, undefined);
});

test("act: a refusal is final, a bad moment is tried again a few times", () => {
  assert.strictEqual(actRetryMs({ status: 404 }, 1), null);
  assert.strictEqual(actRetryMs({ status: 401 }, 1), null);
  assert.strictEqual(actRetryMs({ status: 503 }, 1), 1000);
  assert.strictEqual(actRetryMs({ status: 429 }, 2), 2000);
  assert.strictEqual(actRetryMs(new Error("network"), 5), 10_000);
  assert.strictEqual(actRetryMs(new Error("network"), ACT_TRIES), null);
});
