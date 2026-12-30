// node --test --experimental-strip-types src/sdui/components/signInHosts.test.ts
//
// Where a sign-in may go besides the site: the list compiled in, and the addresses on no list the person is asked about.
import test from "node:test";
import assert from "node:assert";
import { COMPANY_HANDOFFS, GOES_ON_MAX, SIGN_IN_HANDOFFS, goesOnTo } from "./signInHosts.ts";
import { hostAllowed, siteViewOf } from "./siteViewCore.ts";

const SCRIPTS = { shape: "({signIn:false})", findLogin: "({clicked:null})", read: "({text:''})" };
const PROPS = { mode: "signin", url: "https://portal.college.edu/", site: "portal.college.edu", scripts: SCRIPTS };

test("a sign-in may go to a company's; a read never, and nothing else is added by a screen", () => {
  const all = ["portal.college.edu", "college.edu", ...SIGN_IN_HANDOFFS];
  assert.ok(siteViewOf({ ...PROPS, hosts: all }));
  assert.strictEqual(siteViewOf({ ...PROPS, mode: "read", hosts: all }), null);
  assert.strictEqual(siteViewOf({ ...PROPS, hosts: [...all, "evil.example"] }), null);
  assert.ok(hostAllowed("https://acme.okta.com/oauth2/v1/authorize", all));
  assert.ok(!hostAllowed("https://okta.com.evil.example/", all));
  assert.strictEqual(new Set(SIGN_IN_HANDOFFS).size, SIGN_IN_HANDOFFS.length);
  for (const h of COMPANY_HANDOFFS) assert.match(h, /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/);
  assert.throws(() => (SIGN_IN_HANDOFFS as string[]).push("evil.example"));
});

test("a sign-in at an address on no list is asked about", () => {
  const o = { mode: "signin", signingIn: true, let: [] };
  assert.strictEqual(goesOnTo("https://sso.uni-heidelberg.de/idp/profile/SAML2", o), "sso.uni-heidelberg.de");
  assert.strictEqual(goesOnTo("https://idp.example.org/", o), "idp.example.org");
  assert.strictEqual(goesOnTo("https://www.example.org/cas/login?service=x", o), "www.example.org");
  assert.strictEqual(goesOnTo("https://example.org/oauth2/authorize", { ...o, mode: "act" }), "example.org");
});

test("and nothing else is: no advert, no other kind of address, not out of a sign-in, not for ever", () => {
  const o = { mode: "signin", signingIn: true, let: [] };
  for (const u of ["https://ads.example.org/offer", "https://example.org/terms", "https://example.org/blogin", "http://sso.example.org/", "https://a:b@sso.example.org/", "https://sso.example.org:8443/login",
    "https://10.0.0.1/login", "https://sso.router.local/login", "https://localhost/login", "https://xn--pple-43d.com/login", "intent://login", "upi://pay", "not a url"]) assert.strictEqual(goesOnTo(u, o), null, u);
  assert.strictEqual(goesOnTo("https://sso.example.org/", { ...o, mode: "read" }), null);
  assert.strictEqual(goesOnTo("https://sso.example.org/", { ...o, signingIn: false }), null);
  assert.strictEqual(goesOnTo("https://sso.example.org/", { ...o, let: Array(GOES_ON_MAX).fill("x.example") }), null);
});
