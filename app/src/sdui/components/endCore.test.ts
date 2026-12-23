// node --test --experimental-strip-types src/sdui/components/endCore.test.ts
//
// The Wall flows on (Screen.tsx `on.onEndReached`): near the end the page asks for more, once for each height it reaches.
import test from "node:test";
import assert from "node:assert";
import { asksForMore } from "./endCore.ts";

const base = { view: 800, content: 5000, askedAt: 0, ahead: 900 };

test("far from the end it does not ask; within a screenful or so of it, it does", () => {
  assert.equal(asksForMore({ ...base, y: 1000 }), false);
  assert.equal(asksForMore({ ...base, y: 3300 }), true);
});

test("it asks once for a height: the same height again is not asked, a taller page is", () => {
  assert.equal(asksForMore({ ...base, y: 4200, askedAt: 5000 }), false);
  assert.equal(asksForMore({ ...base, y: 7400, content: 8200, askedAt: 5000 }), true);
});

test("a page not yet measured never asks", () => {
  assert.equal(asksForMore({ ...base, y: 0, content: 0 }), false);
  assert.equal(asksForMore({ ...base, y: 0, view: 0 }), false);
});

import { asksForEarlier, keptPlace } from "./endCore.ts";

test("near the top it asks for what came before, once a finger has been on the page, once for each height", () => {
  const top = { y: 120, content: 6000, askedAt: 0, ahead: 600, touched: true };
  assert.equal(asksForEarlier(top), true);
  assert.equal(asksForEarlier({ ...top, touched: false }), false);
  assert.equal(asksForEarlier({ ...top, y: 2000 }), false);
  assert.equal(asksForEarlier({ ...top, askedAt: 6000 }), false);
  assert.equal(asksForEarlier({ ...top, content: 9000, askedAt: 6000 }), true);
});

test("what lands above keeps the reader where they were", () => {
  assert.equal(keptPlace({ y: 80, before: 6000, after: 9200 }), 3280);
  assert.equal(keptPlace({ y: 80, before: 6000, after: 6000 }), null);
  assert.equal(keptPlace({ y: 80, before: 6000, after: 5000 }), null);
});
