import { test } from "node:test";
import assert from "node:assert/strict";
import { keptAfterWrite, ttlMsFor } from "./cacheCore.ts";

test("a screen's lifetime is the server's, capped, and 0 when it asked never to be kept", () => {
  assert.equal(ttlMsFor(1, 900), 1000);
  assert.equal(ttlMsFor(600, 900), 600_000);
  assert.equal(ttlMsFor(86_400, 900), 900_000);
  assert.equal(ttlMsFor(0, 900), 0);
  assert.equal(ttlMsFor(undefined, 900), 0);
  assert.equal(ttlMsFor("x", 900), 0);
  assert.equal(ttlMsFor(-5, 900), 0);
});

test("after a write, a tab checked on every visit is kept and a page kept for minutes is dropped", () => {
  // The Bots app's tabs: cacheTtlSeconds 1.
  assert.equal(keptAfterWrite(1000, 60), true);
  assert.equal(keptAfterWrite(60_000, 60), true);
  // A settings-like page kept ten minutes: trusted without a fetch, so it would show the old value.
  assert.equal(keptAfterWrite(600_000, 60), false);
  assert.equal(keptAfterWrite(60_001, 60), false);
  // Never kept, and the knob at 0: everything dropped, as before.
  assert.equal(keptAfterWrite(0, 60), false);
  assert.equal(keptAfterWrite(1000, 0), false);
  assert.equal(keptAfterWrite(1000, -1), false);
});
