// node --test --experimental-strip-types src/device/quietCore.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { quietCapsFrom, quietOpenFrom } from "./quietCore.ts";

const app = process.cwd();
const of = (state: unknown, open: unknown = true) => ({ quietState: () => state, quietOpen: () => open });

test("the name is said only by a binary that has it on a phone that can", () => {
  assert.deepEqual(quietCapsFrom(null), []);
  assert.deepEqual(quietCapsFrom({}), []);
  assert.deepEqual(quietCapsFrom({ quietState: () => "off" }), []);
  for (const s of ["unavailable", "", undefined, 1]) assert.deepEqual(quietCapsFrom(of(s)), []);
  for (const s of ["on", "off"]) assert.deepEqual(quietCapsFrom(of(s)), ["QuietPhone1"]);
  assert.deepEqual(quietCapsFrom({ quietState: () => { throw new Error("x"); }, quietOpen: () => true }), []);
});

test("opening says whether its screen came up", () => {
  assert.equal(quietOpenFrom(of("off")).outcome, "opened");
  for (const f of [null, of("unavailable"), of("off", false), { quietState: () => "on", quietOpen: () => { throw new Error("x"); } }]) {
    assert.equal(quietOpenFrom(f).outcome, "unavailable");
  }
});

test("the native module gives this side two functions, and neither says anything about the person's phone", () => {
  const dir = join(app, "modules/tulmi-quiet/android/src/main/java/expo/modules/tulmiquiet");
  const said = readdirSync(dir).flatMap((f) => [...readFileSync(join(dir, f), "utf8").matchAll(/\b(?:Async)?Function\("([^"]+)"|\bEvents?\("([^"]+)"/g)].map((m) => m[1] ?? m[2]));
  assert.deepEqual(said.sort(), ["quietOpen", "quietState"]);
});

test("nothing it knows leaves the phone: no network, no log, no shared storage", () => {
  const dir = join(app, "modules/tulmi-quiet/android/src/main/java/expo/modules/tulmiquiet");
  for (const f of readdirSync(dir)) {
    const t = readFileSync(join(dir, f), "utf8");
    assert.ok(!/HttpURLConnection|okhttp|java\.net|\bLog\.[dewiv]\(|println|getExternal/.test(t), f);
  }
  assert.match(readFileSync(join(dir, "QuietStore.kt"), "utf8"), /noBackupFilesDir/);
});

// ------------------------------------------------------------------ the config plugin

const { applicationWith, manifestWith } = createRequire(import.meta.url)(join(app, "modules/tulmi-quiet/plugin/withTulmiQuiet.js"));
const bare = () => ({ application: [{ $: {}, activity: [{ $: { "android:name": ".MainActivity" } }] }] });
const names = (l: { $: Record<string, string> }[] = []) => l.map((e) => e.$["android:name"]);

test("on, every part is in a process of its own, and the four Android calls by itself are switched off", () => {
  const a = manifestWith(bare(), true).application[0];
  const parts = [...a.activity.slice(1), ...a.service, ...a.receiver];
  assert.equal(parts.length, 6);
  for (const p of parts) assert.equal(p.$["android:process"], ":quiet", p.$["android:name"]);
  for (const n of ["QuietHomeActivity", "QuietPinActivity", "QuietListener", "QuietSlotReceiver"]) {
    assert.equal(parts.find((p) => p.$["android:name"].endsWith(n))!.$["android:enabled"], "false", n);
  }
  // Only what Android itself has to start may be started from outside.
  assert.deepEqual(names(parts.filter((p) => p.$["android:exported"] === "true")).map((n) => n.split(".").pop()), ["QuietHomeActivity", "QuietPinActivity", "QuietListener"]);
});

test("a second prebuild changes nothing, and off takes every part back out", () => {
  const on = manifestWith(bare(), true);
  assert.deepEqual(manifestWith(structuredClone(on), true), on);
  const off = manifestWith(structuredClone(on), false);
  assert.deepEqual(names(off.application[0].activity), [".MainActivity"]);
  assert.deepEqual([off.application[0].service, off.application[0].receiver, off.queries], [[], [], undefined]);
});

const MAIN = `class MainApplication : Application(), ReactApplication {
  override fun onCreate() {
    super.onCreate()
    loadReactNative(this)
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    ApplicationLifecycleDispatcher.onConfigurationChanged(this, newConfig)
  }
}
`;

test("the app is not started in the quiet phone's process", () => {
  const on = applicationWith(MAIN, true);
  assert.match(on, /super\.onCreate\(\)\n.*\n\s+if \(expo\.modules\.tulmiquiet\.QuietPhone\.isQuietProcess\(this\)\) return\n\s+loadReactNative/);
  assert.equal(on.split("isQuietProcess").length, 3);
  assert.equal(applicationWith(on, true), on);
  assert.equal(applicationWith(on, false), MAIN);
  assert.throws(() => applicationWith("class MainApplication", true), /withTulmiQuiet/);
});
