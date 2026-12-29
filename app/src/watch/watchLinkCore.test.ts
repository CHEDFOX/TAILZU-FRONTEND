// node --test --experimental-strip-types src/watch/watchLinkCore.test.ts
//
// The Apple Watch's sign-in: a key only for a phone with a paired watch that has X0 on it; a new one when the watch says its
// key is gone; and nothing half-made handed over.

import test from "node:test";
import assert from "node:assert";
import { watchLinkJson, watchStep } from "./watchLinkCore.ts";

const KEY = "xdk_" + "A".repeat(43);
const OTHER = "xdk_" + "B".repeat(43);
const watch = (o: Partial<{ paired: boolean; installed: boolean; keyGone: string }> = {}) => ({ paired: true, installed: true, keyGone: "", ...o });

test("no watch with X0 on it: nothing is made or sent", () => {
  assert.equal(watchStep(null, KEY), null);
  assert.equal(watchStep(watch({ paired: false }), KEY), null);
  assert.equal(watchStep(watch({ installed: false }), null), null);
});

test("a key is made when there is none, or none worth the name", () => {
  assert.deepEqual(watchStep(watch(), null), { make: true });
  assert.deepEqual(watchStep(watch(), "xdt_" + "A".repeat(43)), { make: true });
  assert.deepEqual(watchStep(watch(), ""), { make: true });
});

test("the key held is sent as it is, unless the watch said that very key is gone", () => {
  assert.deepEqual(watchStep(watch(), KEY), { make: false });
  assert.deepEqual(watchStep(watch({ keyGone: OTHER }), KEY), { make: false });
  assert.deepEqual(watchStep(watch({ keyGone: KEY }), KEY), { make: true, replaces: KEY });
});

test("the link: exactly the fields the watch reads, or nothing", () => {
  const good = { api: "https://api.x0bot.com/", supabaseUrl: "https://abc.supabase.co", anonKey: "anon", key: KEY, lang: "hinglish" };
  assert.deepEqual(JSON.parse(watchLinkJson(good)!), { api: "https://api.x0bot.com", supabaseUrl: "https://abc.supabase.co", anonKey: "anon", key: KEY, lang: "hinglish" });
  assert.equal(JSON.parse(watchLinkJson({ ...good, lang: undefined })!).lang, undefined);
  assert.equal(JSON.parse(watchLinkJson({ ...good, lang: "a b" })!).lang, undefined);
  assert.equal(JSON.parse(watchLinkJson({ ...good, api: "http://192.168.1.4:8080" })!).api, "http://192.168.1.4:8080");
  for (const bad of [{ api: "" }, { api: "ftp://x" }, { supabaseUrl: "http://abc.supabase.co" }, { anonKey: "" }, { key: "xdk_short" }, { key: undefined }]) {
    assert.equal(watchLinkJson({ ...good, ...bad }), null, JSON.stringify(bad));
  }
});
